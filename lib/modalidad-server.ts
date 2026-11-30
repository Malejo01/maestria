import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { normalizarModalidad, type Modalidad } from '@/lib/modalidad'

/**
 * AG2 · La modalidad guardada del docente, o null (sin dato, sin la 050 o si la
 * lectura falla): la barra es la misma de siempre. Nunca lanza.
 */
export async function leerModalidad(userId: string): Promise<Modalidad | null> {
  try {
    const filas = (await sql`SELECT to_jsonb(users) ->> 'modalidad' AS modalidad FROM users WHERE id = ${userId} LIMIT 1`) as { modalidad: string | null }[]
    return normalizarModalidad(filas[0]?.modalidad)
  } catch {
    return null
  }
}

/**
 * AC1 · Guarda la modalidad del docente en `users.modalidad` (050). Devuelve
 * la que quedó, o null si no se pudo (la válvula: sin la 050, nada cambia y el
 * docente sigue con la regla B1). Nunca lanza.
 */
export async function guardarModalidad(userId: string, modalidad: Modalidad): Promise<Modalidad | null> {
  try {
    const filas = (await sql`
      UPDATE users SET modalidad = ${modalidad}, updated_at = NOW() WHERE id = ${userId} RETURNING modalidad
    `) as { modalidad: Modalidad }[]
    return filas[0]?.modalidad ?? null
  } catch (error) {
    if ((error as { code?: string })?.code !== '42703') {
      captureRouteFailure(error, { endpoint: 'lib/modalidad-server', operation: 'guardarModalidad' })
    }
    return null
  }
}
