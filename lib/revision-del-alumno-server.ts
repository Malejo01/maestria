import { sql } from '@/lib/db'
import type { FiltroDeRevision } from '@/lib/revision-del-alumno'
import { armarPreguntasErradas, type PreguntaErrada } from '@/lib/preguntas-erradas'

/** CE7a · Tope de preguntas erradas que se leen de un alumno en una tarea (varios intentos incluidos). */
const TOPE_DE_ERRADAS = 60

/**
 * CE7a · Las preguntas cerradas (ni cortas ni largas) que un alumno erró en una tarea, con lo que marcó y la correcta.
 * Solo si la tarea es de un grupo de esta docente (`c.teacher_id`); de otra, vacío. Una sola consulta, en el orden del cuestionario (índice ascendente; con varios intentos, el más nuevo primero).
 * Solo lectura.
 */
export async function preguntasErradasDelAlumno(teacherId: string, filtro: FiltroDeRevision): Promise<PreguntaErrada[]> {
  const filas = (await sql`
    SELECT a.id, a.question_text, a.question_type, a.options, a.selected_answer, a.correct_answer, a.answer_payload, a.topic_name
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    WHERE att.assignment_id = ${filtro.asignacionId} AND att.user_id = ${filtro.alumnoId}
      AND a.is_correct = false
      AND COALESCE(a.question_type, 'multiple_choice') NOT IN ('short_answer', 'essay')
      AND a.answer_payload ->> 'tipo' IS NULL
    ORDER BY a.question_index ASC, a.quiz_attempt_id DESC, a.id ASC
    LIMIT ${TOPE_DE_ERRADAS}
  `) as Fila[]
  return armarPreguntasErradas(filas)
}

type Fila = Record<string, unknown>

/**
 * CE5 · Los intentos de un alumno en una tarea, SOLO si la tarea es de un grupo de esta docente (`c.teacher_id`).
 * De otra docente, o inexistente: vacío, y la pantalla no muestra nada ajeno. Con el nombre del alumno y el título para el aviso.
 */
export async function intentosDelAlumnoEnLaTarea(
  teacherId: string,
  filtro: FiltroDeRevision,
): Promise<{ intentos: Set<number>; alumno: string | null; tarea: string | null }> {
  const filas = (await sql`
    SELECT DISTINCT ON (att.id) att.id, COALESCE(m.display_name, u.name) AS alumno, q.title
    FROM quiz_attempts att
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    JOIN teacher_quizzes q ON q.id = asg.teacher_quiz_id
    LEFT JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id
    LEFT JOIN users u ON u.id = att.user_id
    WHERE att.assignment_id = ${filtro.asignacionId} AND att.user_id = ${filtro.alumnoId}
    ORDER BY att.id
  `) as Fila[]
  return {
    intentos: new Set(filas.map((f) => Number(f.id))),
    alumno: filas[0] ? String(filas[0].alumno ?? '') || null : null,
    tarea: filas[0] ? String(filas[0].title ?? '') || null : null,
  }
}
