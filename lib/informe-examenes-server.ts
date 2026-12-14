import { fechaDeColumna } from '@/lib/fecha-de-columna'
import { sql } from '@/lib/db'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * AO6 · Las fechas de examen de UN alumno para el informe público: una
 * consulta acotada a ese docente y ese alumno (no el listado de todo el
 * grupo). Primero las del grupo (051); si no hay, la de la ficha (027).
 * Sin esas columnas o tablas, vacío.
 */
const faltaLaColumna = (e: unknown) => esFaltaDeMigracion(e)
const dia = (v: unknown) => fechaDeColumna(v)

export async function examenesDelAlumno(teacherId: string, alumnoId: string): Promise<{ fecha: string | null; materia: string | null }[]> {
  try {
    const filas = (await sql`
      SELECT m.fecha_examen, p.subject_name
      FROM classroom_members m
      JOIN classrooms c ON c.id = m.classroom_id
      JOIN teacher_programs p ON p.id = c.teacher_program_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open' AND m.status = 'active'
        AND m.user_id = ${alumnoId} AND m.fecha_examen IS NOT NULL
    `) as { fecha_examen: unknown; subject_name: unknown }[]
    if (filas.length > 0) return filas.map((f) => ({ fecha: dia(f.fecha_examen), materia: f.subject_name ? String(f.subject_name) : null }))
  } catch (error) {
    if (!faltaLaColumna(error)) throw error
  }
  try {
    const filas = (await sql`
      SELECT fecha_examen FROM fichas_alumno
      WHERE teacher_id = ${teacherId} AND user_id = ${alumnoId} AND fecha_examen IS NOT NULL
    `) as { fecha_examen: unknown }[]
    return filas.map((f) => ({ fecha: dia(f.fecha_examen), materia: null }))
  } catch (error) {
    if (faltaLaColumna(error)) return []
    throw error
  }
}
