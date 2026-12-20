import { sql } from '@/lib/db'
import type { FiltroDeRevision } from '@/lib/revision-del-alumno'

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
