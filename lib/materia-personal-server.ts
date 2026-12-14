import { sql } from '@/lib/db'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * BJ7 · El intento sabe de qué materia de «Me preparo solo» es (migración 068).
 *
 * Válvula: sin la columna `quiz_attempts.materia_personal_id`, nada se escribe y
 * el intento se guarda como siempre.
 */
let confirmada = false
let sinColumnaDesde = 0
const RECORDAR_EL_NO_MS = 60_000

export async function tieneLa068(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinColumnaDesde && ahora - sinColumnaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'quiz_attempts' AND column_name = 'materia_personal_id' LIMIT 1
    `) as unknown[]
    confirmada = filas.length > 0
    sinColumnaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa068', error)
    return false
  }
}

/** Para los tests. */
export function olvidarLa068(): void {
  confirmada = false
  sinColumnaDesde = 0
}

/** El id, si es una materia personal de este alumno; si no, null (nunca se confía en el cuerpo). */
export async function materiaPersonalDelAlumno(userId: string, bruto: unknown): Promise<number | null> {
  const id = Number(bruto)
  if (!Number.isSafeInteger(id) || id <= 0) return null
  if (!(await tieneLa068())) return null
  try {
    const filas = (await sql`
      SELECT id FROM teacher_programs WHERE id = ${id} AND user_id = ${userId} AND personal = TRUE LIMIT 1
    `) as { id: number }[]
    return filas.length > 0 ? Number(filas[0].id) : null
  } catch {
    return null
  }
}
