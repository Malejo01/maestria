import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { intentoParaElAlumno } from '@/lib/diagnostico-intento'
import { assignmentState, canStartAssignment } from '@/lib/classrooms'
import { conIntentosDeMas } from '@/lib/intentos-de-mas-server'
import { respuestaSinClave } from '@/lib/intento-sin-clave'

/**
 * El repaso de un intento, tal como lo ve quien lo rindió (cuenta o invitado). Lo usan `/api/quiz/attempt/[id]` y, para el
 * invitado, `/history?intento=`. `userId` sale SIEMPRE de `getViewer()`: de un intento ajeno o inexistente, `null`.
 */
export async function intentoDelAlumno(userId: string, attemptId: string | number) {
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
      tq.title,
      -- EQC1.9: igual que en /api/quiz/history; sin assignment_id y con attempt_number, la tarea se borró.
      (att.assignment_id IS NULL AND att.attempt_number IS NOT NULL) AS tarea_quitada,
      ${esDiagnostico('att', 'tq')} AS es_diagnostico
    FROM quiz_attempts att
    LEFT JOIN classroom_assignments asg ON asg.id = att.assignment_id
    LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE att.id = ${attemptId} AND att.user_id = ${userId}
  `

  if (attempt.length === 0) return null

  // AK: un diagnóstico no es una nota. Al alumno no se le manda cómo le fue
  // (ni el puntaje ni cuál respondió bien); el docente lo ve en su ficha.
  if (attempt[0].es_diagnostico === true) {
    return { attempt: intentoParaElAlumno(attempt[0]), answers: [] }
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

  return {
    attempt: intentoParaElAlumno(attempt[0]),
    answers: sinClave ? answers.map(respuestaSinClave) : answers,
  }
}

/** ¿El intento es de una tarea que el alumno todavía puede volver a rendir? */
async function tareaConIntentosPorDelante(userId: string, assignmentId: unknown): Promise<boolean> {
  if (assignmentId === null || assignmentId === undefined) return false
  const filas = (await sql`
    SELECT a.id, a.opens_at, a.due_at, a.max_attempts, c.status AS classroom_status,
           (SELECT COUNT(*)::int FROM quiz_attempts WHERE assignment_id = a.id AND user_id = ${userId}) AS usados
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id
    WHERE a.id = ${Number(assignmentId)}
    LIMIT 1
  `) as { id: number; opens_at: Date | null; due_at: Date | null; max_attempts: number | null; classroom_status: 'open' | 'closed'; usados: number }[]
  const [f] = await conIntentosDeMas(filas, userId)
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
