import { sql } from '@/lib/db'
import { erradaALaVista } from '@/lib/errada-a-la-vista-sql'
import type { FiltroDeTarea } from '@/lib/revision-del-alumno'
import { armarPreguntasErradas, type PreguntaErrada } from '@/lib/preguntas-erradas'
import type { CuestionarioDeLaTarea } from '@/lib/preguntas-de-la-tarea'

/** C391 · Tope de preguntas erradas distintas que se leen de un alumno en una tarea (los intentos repetidos no cuentan). */
const TOPE_DE_ERRADAS = 60

/**
 * CE7a · Las preguntas cerradas (ni cortas ni largas) que un alumno erró en una tarea, con lo que marcó y la correcta.
 * Solo si la tarea es de un grupo de esta docente (`c.teacher_id`); de otra, vacío. Una sola consulta, en el orden del cuestionario (índice ascendente).
 * C391 · Una fila por pregunta, la del intento más nuevo, con `veces`.
 * C392 · La pregunta es la consigna (sin contar espacios) y la correcta: `question_index` es el lugar entre las respondidas y cambia
 * de un intento a otro. El orden es por el menor índice de cada grupo.
 * Solo lectura.
 */
export async function preguntasErradasDelAlumno(teacherId: string, filtro: FiltroDeTarea, cuestionario?: CuestionarioDeLaTarea | null): Promise<PreguntaErrada[]> {
  const filas = (await sql`
    SELECT id, question_index, question_text, question_type, options, selected_answer, correct_answer, answer_payload, topic_name, veces
    FROM (
      SELECT a.id, a.question_index, a.question_text, a.question_type, a.options, a.selected_answer, a.correct_answer, a.answer_payload, a.topic_name,
             a.quiz_attempt_id,
             (COUNT(*) OVER (PARTITION BY trim(regexp_replace(a.question_text, '\\s+', ' ', 'g')), COALESCE(a.options ->> a.correct_answer, a.answer_payload ->> 'acceptedAnswers', a.answer_payload ->> 'correctAnswer', '')))::int AS veces,
             MIN(a.question_index) OVER (PARTITION BY trim(regexp_replace(a.question_text, '\\s+', ' ', 'g')), COALESCE(a.options ->> a.correct_answer, a.answer_payload ->> 'acceptedAnswers', a.answer_payload ->> 'correctAnswer', '')) AS primer_indice,
             ROW_NUMBER() OVER (PARTITION BY trim(regexp_replace(a.question_text, '\\s+', ' ', 'g')), COALESCE(a.options ->> a.correct_answer, a.answer_payload ->> 'acceptedAnswers', a.answer_payload ->> 'correctAnswer', '') ORDER BY a.quiz_attempt_id DESC, a.id ASC) AS orden
      FROM quiz_answers a
      JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
      JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
      WHERE att.assignment_id = ${filtro.asignacionId} AND att.user_id = ${filtro.alumnoId}
        AND ${erradaALaVista('a')}
    ) erradas
    WHERE orden = 1
    ORDER BY primer_indice ASC, quiz_attempt_id DESC, id ASC
    LIMIT ${TOPE_DE_ERRADAS}
  `) as Fila[]
  return armarPreguntasErradas(filas, cuestionario)
}

/**
 * CO3 · El cuestionario de una tarea, SOLO si el grupo y el cuestionario son de esta docente (`c.teacher_id`, `q.user_id`) y tiene materia.
 * De otra docente, sin cuestionario o sin materia: `null`, y no sale ninguna clave. Solo lectura.
 */
export async function repasoDeLaTarea(teacherId: string, asignacionId: number): Promise<CuestionarioDeLaTarea | null> {
  const filas = (await sql`
    SELECT q.id AS quiz_id, q.teacher_program_id AS materia_id,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('question', p -> 'question') ORDER BY n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) WITH ORDINALITY AS e(p, n)), '[]'::jsonb) AS preguntas
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id AND c.teacher_id = ${teacherId}
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id AND q.user_id = ${teacherId}
    WHERE a.id = ${asignacionId}
    LIMIT 1
  `) as Fila[]
  const f = filas[0]
  if (!f) return null
  const quizId = Number(f.quiz_id)
  const materiaId = Number(f.materia_id)
  if (!Number.isInteger(quizId) || quizId <= 0 || !Number.isInteger(materiaId) || materiaId <= 0 || !Array.isArray(f.preguntas)) return null
  return { quizId, materiaId, preguntas: f.preguntas as unknown[] }
}

type Fila = Record<string, unknown>

/**
 * CE5 · Los intentos de un alumno en una tarea, SOLO si la tarea es de un grupo de esta docente (`c.teacher_id`).
 * De otra docente, o inexistente: vacío, y la pantalla no muestra nada ajeno. Con el nombre del alumno y el título para el aviso.
 */
export async function intentosDelAlumnoEnLaTarea(
  teacherId: string,
  filtro: FiltroDeTarea,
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

/**
 * L15-a · El nombre de un alumno, SOLO si es miembro activo de un grupo de esta docente (como las listas de correcciones, EQB39.1).
 * De otra docente, o inexistente: `null`. Solo lectura.
 */
export async function nombreDelAlumno(teacherId: string, alumnoId: string): Promise<string | null> {
  const [f] = (await sql`
    SELECT COALESCE(m.display_name, u.name, 'Alumno') AS alumno
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id AND c.teacher_id = ${teacherId}
    LEFT JOIN users u ON u.id = m.user_id
    WHERE m.user_id = ${alumnoId} AND m.status = 'active'
    ORDER BY m.classroom_id
    LIMIT 1
  `) as Fila[]
  return f ? String(f.alumno) : null
}
