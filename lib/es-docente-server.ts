import { sql } from '@/lib/db'

/** LS335 · ¿El usuario es DOCENTE en la base? (Una sola copia: estaba en cuatro rutas de programas.) */
export async function esDocenteEnLaBase(userId: string): Promise<boolean> {
  const rows = await sql`
    SELECT COALESCE(role, 'ALUMNO') AS role
    FROM users
    WHERE id = ${userId}
    LIMIT 1
  `
  return rows.length > 0 && rows[0].role === 'DOCENTE'
}
