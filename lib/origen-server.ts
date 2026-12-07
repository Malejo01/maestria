import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { COOKIE_DE_CONSENTIMIENTO, consentimientoDeLaCookie } from '@/lib/hitos'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { COOKIE_DE_ORIGEN, leerCookieDeOrigen, type Origen, type PersonaConOrigen } from '@/lib/origen'

/**
 * Ronda V · V1 — El canal de la primera visita, al registrarse. Lee la cookie
 * del middleware y lo guarda en `users` sólo si todavía no tenía (nunca pisa).
 *
 * Válvula: sin la 044 (o sin cookie), no hace nada. Nunca lanza: el registro
 * no puede fallar por esto.
 */
export async function leerOrigenDeLaCookie(): Promise<Origen | null> {
  return (await leerCookiesDelRegistro()).origen
}

/** AW1: las dos cookies del registro (origen y consentimiento de Meta) en una sola lectura. */
export async function leerCookiesDelRegistro(): Promise<{ origen: Origen | null; consintioMeta: boolean }> {
  try {
    const jar = await cookies()
    return {
      origen: leerCookieDeOrigen(jar.get(COOKIE_DE_ORIGEN)?.value),
      consintioMeta: consentimientoDeLaCookie(jar.get(COOKIE_DE_CONSENTIMIENTO)?.value),
    }
  } catch {
    return { origen: null, consintioMeta: false }
  }
}

/** `origenYaLeido`: AW1, para no leer la cookie dos veces en el registro. */
export async function registrarOrigen(userId: string, origenYaLeido?: Origen | null): Promise<void> {
  try {
    const origen = origenYaLeido === undefined ? await leerOrigenDeLaCookie() : origenYaLeido
    if (!origen) return
    // AW1: con sólo UTM (sin canal, ref ni anuncio) no hay nada que guardar en `users`.
    if (!origen.origen && !origen.ref && !origen.campana) return
    // AA2: la campaña de un anuncio (`AD-…`) va en `origen_ref`, sin migración;
    // al leerla, `separarRef` la distingue de un referido.
    await sql`
      UPDATE users
      SET origen = ${origen.origen}, origen_ref = ${origen.campana ?? origen.ref}, origen_el = ${origen.el ?? null}::date
      WHERE id = ${userId} AND origen IS NULL AND origen_ref IS NULL
    `
  } catch (error) {
    console.warn('[origen] no se guardó el canal (¿falta la 044?):', (error as { code?: string })?.code ?? error)
  }
}

/** Todas las personas con su canal y su rol (los invitados cuentan como alumnos). Sin la 044, todas "sin dato". */
export async function personasConOrigen(): Promise<PersonaConOrigen[]> {
  const filas = (await sql`
    SELECT id, role, email, to_jsonb(users) ->> 'origen' AS origen FROM users
    WHERE COALESCE((to_jsonb(users) ->> 'ejemplo')::boolean, false) = false
  `) as { id: string; role: string | null; email: string | null; origen: string | null }[]
  // AW2: sin admins ni usuarios de ejemplo.
  return filas.filter((f) => !isAdminEmail(f.email)).map((f) => ({ origen: f.origen, rol: f.role === 'DOCENTE' ? 'DOCENTE' : 'ALUMNO', id: f.id }) as PersonaConOrigen & { id: string })
}
