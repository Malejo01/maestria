import { sql } from '@/lib/db'
import { hashDelToken, nuevoTokenDeInvitacion, tokenConForma, venceElDe } from '@/lib/instituciones'
import { institucionesDisponibles, MAXIMO_DE_INVITACIONES_VIGENTES } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * L57 (C681) · El link que suma como coordinación (migración 093). Lo crea solo el admin (ADMIN_EMAILS, ya verificado por quien
 * llama), para un instituto del portal sin coordinación: entra una persona nueva, sin cursos. Sin la 093 no se ofrece, no se
 * marca nada y ningún link es de coordinación. Nunca devuelve el hash.
 */

export type ResultadoDeCoordinacion =
  | { ok: true; id: number; token: string; venceEl: Date }
  | { ok: false; motivo: 'apagado' | 'no_existe' | 'ya_tiene' | 'tope' }

/** La lectura que solo decide qué se muestra: si no se puede, se muestra como sin la 093. */
async function oSinNada<T>(operacion: string, leer: () => Promise<T>, sinNada: T): Promise<T> {
  try {
    return (await institucionesDisponibles()) ? await leer() : sinNada
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/invitacion-de-coordinacion-server', operation: operacion })
    return sinNada
  }
}

export async function hayInvitacionDeCoordinacion(): Promise<boolean> {
  return oSinNada('hay', async () => {
    await sql`SELECT rol FROM invitaciones_institucion LIMIT 0`
    return true
  }, false)
}

/** Las invitaciones sin usar de ese instituto que son de coordinación, para marcarlas en la lista. */
export async function idsDeInvitacionesDeCoordinacion(institucionId: number): Promise<number[]> {
  return oSinNada('ids', async () => {
    const filas = (await sql`
      SELECT id FROM invitaciones_institucion WHERE institucion_id = ${institucionId} AND usada_el IS NULL AND rol = 'coordinacion'
    `) as { id: number }[]
    return filas.map((f) => Number(f.id))
  }, [])
}

/** Para lo que lee quien abre el link, antes de aceptarlo. */
export async function esInvitacionDeCoordinacion(token: string): Promise<boolean> {
  return oSinNada('token', async () => {
    if (!tokenConForma(token)) return false
    const filas = (await sql`
      SELECT 1 AS hay FROM invitaciones_institucion
      WHERE token_hash = ${hashDelToken(token)} AND usada_el IS NULL AND vence_el > NOW() AND rol = 'coordinacion'
      LIMIT 1
    `) as { hay: number }[]
    return filas.length > 0
  }, false)
}

/**
 * ¿Es un link de coordinación sin usar de un instituto que ya tiene una? No mira el vencimiento: al aceptarse uno, los otros
 * quedan vencidos, y a quien los abre se le dice por qué. Uno revocado se borra y no llega acá.
 */
export async function coordinacionYaAsignada(token: string): Promise<boolean> {
  return oSinNada('asignada', async () => {
    if (!tokenConForma(token)) return false
    const filas = (await sql`
      SELECT 1 AS hay FROM invitaciones_institucion v
      WHERE v.token_hash = ${hashDelToken(token)} AND v.usada_el IS NULL AND v.rol = 'coordinacion'
        AND EXISTS (SELECT 1 FROM miembros_institucion c WHERE c.institucion_id = v.institucion_id AND c.rol = 'coordinacion')
      LIMIT 1
    `) as { hay: number }[]
    return filas.length > 0
  }, false)
}

export async function crearInvitacionDeCoordinacion(institucionId: number, adminId: string, ahora: Date = new Date()): Promise<ResultadoDeCoordinacion> {
  if (!(await institucionesDisponibles())) return { ok: false, motivo: 'apagado' }
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDe(ahora)
  try {
    const [f] = (await sql`
      WITH instituto AS (
        SELECT id FROM instituciones WHERE id = ${institucionId} AND slug IS NOT NULL
      ),
      coordinado AS (
        SELECT COUNT(*)::int AS n FROM miembros_institucion WHERE institucion_id = ${institucionId} AND rol = 'coordinacion'
      ),
      vigentes AS (
        SELECT COUNT(*)::int AS n FROM invitaciones_institucion
        WHERE institucion_id = ${institucionId} AND usada_el IS NULL AND vence_el > NOW()
      ),
      nueva AS (
        INSERT INTO invitaciones_institucion (institucion_id, token_hash, creada_por, vence_el, rol)
        SELECT i.id, ${hashDelToken(token)}, ${adminId}, ${venceEl.toISOString()}, 'coordinacion'
        FROM instituto i, vigentes v, coordinado c
        WHERE v.n < ${MAXIMO_DE_INVITACIONES_VIGENTES} AND c.n = 0
        RETURNING id
      )
      SELECT (SELECT COUNT(*)::int FROM instituto) AS existe, (SELECT n FROM coordinado) AS coordinado, (SELECT id FROM nueva) AS id
    `) as { existe: number; coordinado: number; id: number | null }[]
    if (!f || Number(f.existe) === 0) return { ok: false, motivo: 'no_existe' }
    if (f.id === null || f.id === undefined) return { ok: false, motivo: Number(f.coordinado) > 0 ? 'ya_tiene' : 'tope' }
    return { ok: true, id: Number(f.id), token, venceEl }
  } catch (error) {
    if (esFaltaDeMigracion(error)) return { ok: false, motivo: 'apagado' }
    throw error
  }
}
