import { sql } from '@/lib/db'
import { diasHastaElExamen } from '@/lib/autodidacta'
import { elegirParaRepasar, practicoHace, VENTANA_DIAS_REPASO, type FilaGuardada } from '@/lib/repaso'
import type { Question } from '@/lib/types'

/**
 * Ronda X · X2 — Lo guardado del alumno para el repaso espaciado.
 *
 * No entra lo de una tarea que todavía se puede hacer: repasar sus preguntas
 * sería ver las respuestas antes de rendirla. De una tarea, sólo lo de las que
 * ya vencieron (las sin fecha de cierre quedan afuera: decisión conservadora).
 */
async function filasDelAlumno(userId: string): Promise<FilaGuardada[]> {
  const filas = (await sql`
    SELECT a.question_id, a.question_text, a.question_type, a.options, a.correct_answer, a.answer_payload, a.is_correct,
           a.explanation, a.topic_name, COALESCE(t.completed_at, a.created_at) AS el, t.subject AS materia
    FROM quiz_answers a
    JOIN quiz_attempts t ON t.id = a.quiz_attempt_id
    LEFT JOIN classroom_assignments asg ON asg.id = t.assignment_id
    LEFT JOIN teacher_quizzes tq ON tq.id = asg.teacher_quiz_id
    WHERE t.user_id = ${userId}
      -- AK: las preguntas de un diagnóstico no se repasan: traerían qué respondió bien y la respuesta correcta.
      AND COALESCE(to_jsonb(tq) ->> 'tipo', 'tarea') <> 'diagnostico'
      AND a.created_at > NOW() - make_interval(days => ${VENTANA_DIAS_REPASO})
      AND (t.assignment_id IS NULL OR (asg.due_at IS NOT NULL AND asg.due_at < NOW()))
    ORDER BY a.created_at DESC
    LIMIT 3000
  `) as (Omit<FilaGuardada, 'el'> & { el: string | Date })[]
  return filas.map((f) => ({ ...f, el: new Date(f.el).toISOString(), materia: String(f.materia ?? '') }))
}

/** Lo que toca repasar hoy (de todo, o de una materia del autodidacta). */
export async function paraRepasarHoy(userId: string, materia?: string, ahora = new Date()): Promise<Question[]> {
  const diasAlExamen = materia ? await diasAlExamenDeLaMateria(userId, materia, ahora) : null
  return elegirParaRepasar(await filasDelAlumno(userId), ahora, { materia, diasAlExamen })
}

/**
 * BK3 · Los días que faltan al examen de la materia personal con ese nombre (para comprimir el repaso en la
 * semana del final). null si no hay fecha o no se puede leer: el repaso sigue con los intervalos de siempre.
 */
async function diasAlExamenDeLaMateria(userId: string, materia: string, ahora: Date): Promise<number | null> {
  try {
    const [f] = (await sql`
      SELECT fecha_examen FROM teacher_programs
      WHERE user_id = ${userId} AND subject_name = ${materia} AND personal = TRUE AND status = 'active' AND fecha_examen IS NOT NULL
      ORDER BY id DESC LIMIT 1
    `) as { fecha_examen: string | Date | null }[]
    return f?.fecha_examen ? diasHastaElExamen(ahora, new Date(f.fecha_examen).toISOString().slice(0, 10)) : null
  } catch {
    return null
  }
}

/** Para la campanita: cuántas tocan hoy, y si practicó en la última semana. */
export async function repasoParaAvisar(userId: string, ahora = new Date()): Promise<{ cuantas: number; practicoEnLaSemana: boolean }> {
  const filas = await filasDelAlumno(userId)
  return { cuantas: elegirParaRepasar(filas, ahora).length, practicoEnLaSemana: practicoHace(filas, ahora) }
}
