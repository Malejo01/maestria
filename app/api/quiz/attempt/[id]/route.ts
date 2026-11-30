import { sql } from '@/lib/db'
import { auth } from '@/auth'
import { NextResponse } from 'next/server'
import { intentoParaElAlumno } from '@/lib/diagnostico-intento'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    const userId = session?.user?.id ?? null
    
    if (!userId) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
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

    return NextResponse.json({
      attempt: intentoParaElAlumno(attempt[0]),
      answers
    })

  } catch (error) {
    console.error('[v0] Error fetching attempt details:', error)
    console.error('[v0] Error details:', error instanceof Error ? error.message : String(error))
    return NextResponse.json(
      { error: 'Error al obtener los detalles del intento', details: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
