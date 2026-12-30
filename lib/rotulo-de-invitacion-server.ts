import { sql } from '@/lib/db'
import { hashDelToken } from '@/lib/instituciones'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * L62-6 · La columna `invitaciones_institucion.para_quien` (094), siempre con válvula: sin la columna no se pide ni se
 * muestra el rótulo. Quien llama ya verificó que administra las invitaciones de ese instituto.
 *
 * EL ROTULO PUEDE NOMBRAR A UNA PERSONA, así que dura lo que dura la invitación: se borra al aceptarla, y al vencer (no hay
 * tarea programada: se barre cada vez que se lee la lista). Revocarla borra la fila entera.
 */

function avisar(error: unknown, operacion: string): void {
  if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/rotulo-de-invitacion-server', operation: operacion })
}

/** Anota el rótulo de una invitación recién creada. Si no se puede, la invitación vale igual. */
export async function guardarParaQuien(institucionId: number, invitacionId: number, paraQuien: string): Promise<void> {
  try {
    await sql`
      UPDATE invitaciones_institucion SET para_quien = ${paraQuien}
      WHERE id = ${invitacionId} AND institucion_id = ${institucionId} AND usada_el IS NULL
    `
  } catch (error) {
    avisar(error, 'guardar')
  }
}

/**
 * Borra el rótulo de la invitación que se acaba de aceptar. Aparte y no dentro de la sentencia que la gasta: ahí, sin la
 * 094, la falta de la columna tumbaría la aceptación. Si falla, el barrido de la lista la alcanza.
 */
export async function borrarParaQuienDeLaUsada(token: string): Promise<void> {
  try {
    const tokenHash = hashDelToken(token)
    await sql`UPDATE invitaciones_institucion SET para_quien = NULL WHERE token_hash = ${tokenHash} AND usada_el IS NOT NULL`
  } catch (error) {
    avisar(error, 'borrar')
  }
}

/** Los rótulos de las invitaciones sin usar, por id. null si no se pueden leer (sin la 094): no se ofrece el campo. */
export async function rotulosDeInvitaciones(institucionId: number): Promise<Record<number, string> | null> {
  try {
    await sql`
      UPDATE invitaciones_institucion SET para_quien = NULL
      WHERE institucion_id = ${institucionId} AND para_quien IS NOT NULL AND (usada_el IS NOT NULL OR vence_el <= NOW())
    `
    const filas = (await sql`
      SELECT id, para_quien FROM invitaciones_institucion WHERE institucion_id = ${institucionId} AND usada_el IS NULL
    `) as { id: number; para_quien: string | null }[]
    return Object.fromEntries(filas.filter((f) => f.para_quien).map((f) => [Number(f.id), String(f.para_quien)]))
  } catch (error) {
    avisar(error, 'leer')
    return null
  }
}
