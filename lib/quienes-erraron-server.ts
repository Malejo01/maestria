import { sql } from '@/lib/db'
import { destinatarioDeFila, visibleParaAlumno } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'

type Fila = Record<string, unknown>

/** CQ5 · Más nombres que esto no se leen: un grupo no pasa de unos cientos. */
const TOPE_DE_NOMBRES = 500

/**
 * CQ5 · (D7) Quiénes erraron UNA pregunta de UNA tarea, por su nombre en el grupo. Solo para la docente dueña, y de a una
 * pregunta: los nombres nunca viajan en la lista general (`masErradasDeLaTarea`). Mismo criterio que la lista: el primer
 * intento de cada miembro activo, el destinatario de la tarea y `is_correct = false` en ese `question_index`.
 *
 * El dueño se comprueba en el SQL (`c.teacher_id`): de un grupo de otra docente, o una tarea que no es de ese grupo, es
 * `null` y no se lee ninguna respuesta. Devuelve solo `display_name` (sin ids ni mails), ordenados. Solo lectura, sin IA.
 */
export async function quienesErraronLaPregunta(teacherId: string, classroomId: number, assignmentId: number, indice: number): Promise<string[] | null> {
  const tareas = (await sql`
    SELECT a.id,
           to_jsonb(a) ->> 'solo_user_id' AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id AND c.teacher_id = ${teacherId}
    WHERE a.id = ${assignmentId} AND a.classroom_id = ${classroomId}
    LIMIT 1
  `) as Fila[]
  if (!tareas[0]) return null
  const [tarea] = await conDestinatarios([tareas[0]])
  const destinatario = destinatarioDeFila(tarea)

  // El primer intento de cada miembro activo del grupo (el más antiguo, no el mejor).
  const filas = (await sql`
    WITH primeros AS (
      SELECT DISTINCT ON (att.user_id) att.id, att.user_id
      FROM quiz_attempts att
      JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
      JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active' AND m.user_id <> c.teacher_id
      WHERE att.assignment_id = ${assignmentId} AND att.classroom_id = ${classroomId}
      ORDER BY att.user_id, att.completed_at ASC NULLS LAST, att.id ASC
    )
    SELECT p.user_id, m.display_name, a.is_correct
    FROM primeros p
    JOIN quiz_answers a ON a.quiz_attempt_id = p.id AND a.question_index = ${indice} AND a.is_correct = false AND a.answer_payload -> 'noCuenta' IS NULL
    JOIN classroom_members m ON m.classroom_id = ${classroomId} AND m.user_id = p.user_id AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id)
    ORDER BY p.user_id ASC
    LIMIT ${TOPE_DE_NOMBRES}
  `) as Fila[]

  const vistos = new Set<string>()
  const nombres: string[] = []
  for (const f of filas) {
    if (typeof f.user_id !== 'string' || vistos.has(f.user_id)) continue
    if (f.is_correct !== false || !visibleParaAlumno(destinatario, f.user_id)) continue
    const nombre = typeof f.display_name === 'string' ? f.display_name.trim() : ''
    if (!nombre) continue
    vistos.add(f.user_id)
    nombres.push(nombre)
  }
  return nombres.sort((a, b) => a.localeCompare(b, 'es'))
}
