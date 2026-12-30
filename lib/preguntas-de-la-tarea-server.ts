import { sql } from '@/lib/db'
import { destinatarioDeFila, esDelGrupo, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'
import { armarMasErradas, cuantasPorLaMitad, sinLaPreguntaCortada, type CuestionarioDeLaTarea, type PreguntaMasErrada } from '@/lib/preguntas-de-la-tarea'

/**
 * CL3 · Tope de respuestas que se leen de una tarea (alumnos × preguntas del primer intento): 20.000 cubre, por
 * ejemplo, 200 alumnos × 100 preguntas. Si se alcanza, la última pregunta leída puede venir incompleta y se descarta
 * (`sinLaPreguntaCortada`): las que quedan tienen sus conteos enteros; las posteriores no se leyeron.
 */
const TOPE_DE_RESPUESTAS = 20_000

type Fila = Record<string, unknown>

/**
 * CL3 · Las preguntas que más erró el grupo en UNA tarea, por el primer intento de cada alumno activo al que la tarea alcanza.
 * El dueño se comprueba en el SQL (`c.teacher_id`): de un grupo de otra docente, o una tarea que no es de ese grupo, es `null`
 * y no se lee ninguna respuesta. Dos lecturas: la tarea (con el permiso) y las respuestas. Solo lectura, sin IA.
 */
export interface MasErradasDeLaTarea {
  preguntas: PreguntaMasErrada[]
  /** EQD6.1 · Cuántas erró la mitad o más, contadas antes de recortar la lista. */
  porLaMitad: number
  /** CM3 · La materia del cuestionario de la tarea si es de la docente; `null` si no hay con qué armar un repaso. */
  repaso: { materiaId: number } | null
}

export async function masErradasDeLaTarea(teacherId: string, classroomId: number, assignmentId: number): Promise<MasErradasDeLaTarea | null> {
  const tareas = (await sql`
    SELECT a.id,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
           q.id AS quiz_id, q.teacher_program_id AS quiz_program_id,
           COALESCE((SELECT jsonb_agg(jsonb_build_object('question', p -> 'question') ORDER BY n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) WITH ORDINALITY AS e(p, n)), '[]'::jsonb) AS quiz_questions
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id AND c.teacher_id = ${teacherId}
    LEFT JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id AND q.user_id = ${teacherId}
    WHERE a.id = ${assignmentId} AND a.classroom_id = ${classroomId}
    LIMIT 1
  `) as Fila[]
  if (!tareas[0]) return null
  const [tarea] = await conDestinatarios([tareas[0]])
  const destinatario = destinatarioDeFila(tarea)
  // CM3: solo un cuestionario de la docente (el JOIN lo comprueba) y con materia permite claves.
  const quizId = Number(tareas[0].quiz_id)
  const materiaId = Number(tareas[0].quiz_program_id)
  const cuestionario: CuestionarioDeLaTarea | null =
    Number.isInteger(quizId) && quizId > 0 && Number.isInteger(materiaId) && materiaId > 0 && Array.isArray(tareas[0].quiz_questions)
      ? { quizId, materiaId, preguntas: tareas[0].quiz_questions as unknown[] }
      : null

  // A quiénes alcanza (`null`: a todo el grupo). Va en el SQL porque la consigna viaja solo en la primera fila de cada pregunta: si esa
  // fuera de alguien que quedó afuera de la tarea, al filtrarla después la pregunta se quedaría sin texto. La regla sigue siendo `visibleParaAlumno`.
  const alcanza = esDelGrupo(destinatario) ? null : [destinatario.soloUserId, ...(destinatario.lista?.userIds ?? [])].filter((id): id is string => id !== null)

  // El primer intento de cada alumno activo del grupo (el más antiguo, no el mejor).
  // La consigna, las opciones y el payload son casi iguales en todos los alumnos: van enteros en la primera fila de cada pregunta
  // (de ahí sale lo que se muestra); en las demás erradas va solo lo que se marcó, y en las acertadas, nada.
  const filas = (await sql`
    WITH primeros AS (
      SELECT DISTINCT ON (att.user_id) att.id, att.user_id
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
      JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active' AND m.user_id <> c.teacher_id
      WHERE att.assignment_id = ${assignmentId} AND att.classroom_id = ${classroomId}
        AND (${alcanza}::text[] IS NULL OR att.user_id = ANY(${alcanza}::text[]))
      ORDER BY att.user_id, att.completed_at ASC NULLS LAST, att.id ASC
    )
    SELECT p.user_id, a.question_id, a.question_index, a.question_type, a.selected_answer, a.is_correct,
           CASE WHEN RANK() OVER (PARTITION BY a.question_id, a.question_index, a.is_correct IS NULL ORDER BY p.user_id) = 1 THEN a.question_text END AS question_text,
           CASE WHEN RANK() OVER (PARTITION BY a.question_id, a.question_index, a.is_correct IS NULL ORDER BY p.user_id) = 1 THEN a.correct_answer END AS correct_answer,
           CASE WHEN RANK() OVER (PARTITION BY a.question_id, a.question_index, a.is_correct IS NULL ORDER BY p.user_id) = 1 THEN a.topic_name END AS topic_name,
           CASE WHEN RANK() OVER (PARTITION BY a.question_id, a.question_index, a.is_correct IS NULL ORDER BY p.user_id) = 1 OR a.is_correct = false THEN a.options END AS options,
           CASE WHEN RANK() OVER (PARTITION BY a.question_id, a.question_index, a.is_correct IS NULL ORDER BY p.user_id) = 1 THEN a.answer_payload
                WHEN a.is_correct = false THEN jsonb_build_object(
                  'selectedAnswer', a.answer_payload -> 'selectedAnswer', 'selectedValue', a.answer_payload -> 'selectedValue',
                  'selectedText', a.answer_payload -> 'selectedText', 'options', a.answer_payload -> 'options')
           END AS answer_payload
    FROM primeros p
    JOIN quiz_answers a ON a.quiz_attempt_id = p.id
    ORDER BY a.question_index ASC, p.user_id ASC
    LIMIT ${TOPE_DE_RESPUESTAS}
  `) as Fila[]

  const leidas = sinLaPreguntaCortada(filas, TOPE_DE_RESPUESTAS).filter((f) => typeof f.user_id === 'string' && visibleParaAlumno(destinatario, f.user_id))
  const preguntas = armarMasErradas(leidas, cuestionario)
  // Sin lista (muy pocos alumnos) tampoco hay cuenta.
  return { preguntas, porLaMitad: preguntas.length === 0 ? 0 : cuantasPorLaMitad(leidas), repaso: cuestionario ? { materiaId: cuestionario.materiaId } : null }
}
