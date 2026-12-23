import { sql } from '@/lib/db'
import type { Lectura } from '@/lib/avisos/tipos'
import { esFaltaDeMigracion, faltaLaTabla } from '@/lib/valvula-de-migracion'
import { aIso as iso } from '@/lib/a-iso'

/**
 * P3 · Hasta cuándo alguien marcó sus avisos como leídos, para cualquier rol
 * (migración 035, `avisos_lectura`).
 *
 * La válvula, sin la 035 (42P01):
 *   - docente → la columna de la 034 (`users.avisos_docente_visto_el`), como
 *     antes; sin la 034 tampoco, sin "no leídos".
 *   - alumno o invitado → la campanita sin "no leídos" ni "Marcar todo".
 */
const faltaColumna = (e: unknown) => esFaltaDeMigracion(e)

async function lecturaDeLa034(userId: string): Promise<Lectura> {
  try {
    const filas = (await sql`SELECT avisos_docente_visto_el AS v, created_at FROM users WHERE id = ${userId}`) as { v: string | Date | null; created_at?: string | Date | null }[]
    return { vistoEl: iso(filas[0]?.v), puedeMarcar: true, cuentaDesde: iso(filas[0]?.created_at) }
  } catch (error) {
    if (faltaColumna(error)) return { vistoEl: null, puedeMarcar: false }
    throw error
  }
}

export async function leerLectura(userId: string, { esDocente }: { esDocente: boolean }): Promise<Lectura> {
  try {
    // EQB24.2 · Desde `users`: quien nunca marcó nada no tiene fila en `avisos_lectura`, y el alta hace falta igual.
    const filas = (await sql`
      SELECT l.visto_el, u.created_at
      FROM users u
      LEFT JOIN avisos_lectura l ON l.user_id = u.id
      WHERE u.id = ${userId}
    `) as { visto_el: string | Date | null; created_at?: string | Date | null }[]
    return { vistoEl: iso(filas[0]?.visto_el), puedeMarcar: true, cuentaDesde: iso(filas[0]?.created_at) }
  } catch (error) {
    if (!faltaLaTabla(error)) throw error
    return esDocente ? lecturaDeLa034(userId) : { vistoEl: null, puedeMarcar: false }
  }
}

/** "Marcar todo como leído": desde ahora, lo anterior está leído. */
export async function marcarTodoLeido(userId: string, { esDocente }: { esDocente: boolean }): Promise<void> {
  try {
    await sql`
      INSERT INTO avisos_lectura (user_id, visto_el) VALUES (${userId}, NOW())
      ON CONFLICT (user_id) DO UPDATE SET visto_el = NOW()
    `
  } catch (error) {
    if (!faltaLaTabla(error)) throw error
    if (!esDocente) return
    try {
      await sql`UPDATE users SET avisos_docente_visto_el = NOW() WHERE id = ${userId}`
    } catch (e) {
      if (!faltaColumna(e)) throw e
    }
  }
}
