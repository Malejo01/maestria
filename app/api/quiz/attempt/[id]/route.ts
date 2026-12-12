import { sql } from '@/lib/db'
import { errorParaLog } from '@/lib/log-seguro'
import { getViewer } from '@/lib/auth-session'
import { NextResponse } from 'next/server'
import { intentoParaElAlumno } from '@/lib/diagnostico-intento'
import { assignmentState, canStartAssignment } from '@/lib/classrooms'
import { respuestaSinClave } from '@/lib/intento-sin-clave'
import { ERRORES_API } from '@/lib/textos'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const viewer = await getViewer()
    const userId = viewer && !viewer.isGuest ? viewer.id : null
    
    if (!userId) {
      return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
    }

    const { id: attemptId } = await params

    // Verificar que el intento pertenece al usuario (user_id = clerk_id directamente)
    const attempt = await sql`
      SELECT 
        att.id,
        att.subject,
        att.mode,
        att.topics,
        att.total_questions,
        att.correct_answers,
        att.incorrect_answers,
        att.score,
        att.passed,
        att.completed_at,
        att.assignment_id,
        (COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') = 'diagnostico') AS es_diagnostico
      FROM quiz_attempts att
      LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
      LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
      WHERE att.id = ${attemptId} AND att.user_id = ${userId}
    `

    if (attempt.length === 0) {
      return NextResponse.json({ error: 'Intento no encontrado' }, { status: 404 })
    }

    // AK: un diagnóstico no es una nota. Al alumno no se le manda cómo le fue
    // (ni el puntaje ni cuál respondió bien); el docente lo ve en su ficha.
    if (attempt[0].es_diagnostico === true) {
      return NextResponse.json({ attempt: intentoParaElAlumno(attempt[0]), answers: [] })
    }

    // Obtener las respuestas del intento
    const answers = await sql`
      SELECT
        id,
        question_index,
        question_id,
        question_text,
        question_type,
        options,
        selected_answer,
        correct_answer,
        answer_payload,
        is_correct,
        explanation,
        error_explanation,
        topic_name
      FROM quiz_answers
      WHERE quiz_attempt_id = ${attemptId}
      ORDER BY question_index
    `

    // AL0: de una tarea con intentos por delante, sin la clave.
    const sinClave = await tareaConIntentosPorDelante(userId, attempt[0].assignment_id)

    return NextResponse.json({
      attempt: intentoParaElAlumno(attempt[0]),
      answers: sinClave ? answers.map(respuestaSinClave) : answers
    })

  } catch (error) {
    console.error('[v0] Error fetching attempt details:', errorParaLog(error))
    console.error('[v0] Error details:', error instanceof Error ? error.message : String(error))
    return NextResponse.json(
      { error: 'No pudimos abrir el intento. Probá de nuevo en un momento.' },
      { status: 500 }
    )
  }
}

/** ¿El intento es de una tarea que el alumno todavía puede volver a rendir? */
async function tareaConIntentosPorDelante(userId: string, assignmentId: unknown): Promise<boolean> {
  if (assignmentId === null || assignmentId === undefined) return false
  const filas = (await sql`
    SELECT a.opens_at, a.due_at, a.max_attempts, c.status AS classroom_status,
           (SELECT COUNT(*)::int FROM quiz_attempts WHERE assignment_id = a.id AND user_id = ${userId}) AS usados
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    WHERE a.id = ${Number(assignmentId)}
    LIMIT 1
  `) as { opens_at: Date | null; due_at: Date | null; max_attempts: number | null; classroom_status: 'open' | 'closed'; usados: number }[]
  const f = filas[0]
  if (!f) return false
  const estado = assignmentState(
    {
      opensAt: f.opens_at ? new Date(f.opens_at).toISOString() : null,
      dueAt: f.due_at ? new Date(f.due_at).toISOString() : null,
      maxAttempts: f.max_attempts === null ? null : Number(f.max_attempts),
    },
    Number(f.usados),
    new Date(),
    f.classroom_status,
  )
  return canStartAssignment(estado)
}
