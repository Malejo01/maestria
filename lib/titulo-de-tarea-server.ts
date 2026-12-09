import { sql } from '@/lib/db'
import { getTeacherViewer } from '@/lib/auth-session'

/**
 * BD15 · El nombre de una tarea para la pestaña del navegador, solo si es del
 * docente que mira (`user_id`, el mismo dueño que exigen las rutas de la tarea).
 * Otro docente, un alumno, un id que no existe o cualquier fallo dan `null`:
 * el llamador usa el título genérico y nunca se confirma que la tarea existe.
 */
export async function tituloDeTareaDelDocente(idCrudo: string): Promise<string | null> {
  try {
    const id = Number(idCrudo)
    if (!Number.isInteger(id) || id <= 0) return null
    const docente = await getTeacherViewer()
    if (!docente) return null
    const filas = (await sql`
      SELECT title FROM teacher_quizzes WHERE id = ${id} AND user_id = ${docente.id} LIMIT 1
    `) as { title: string | null }[]
    return filas[0]?.title ?? null
  } catch {
    return null
  }
}
