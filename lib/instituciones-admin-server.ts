import { sql } from '@/lib/db'
import { estadoDeInvitacion, hashDelToken, nuevoTokenDeInvitacion, venceElDe, type RolEnInstitucion } from '@/lib/instituciones'
import { institucionesDisponibles, MAXIMO_DE_INVITACIONES_VIGENTES } from '@/lib/instituciones-server'

/**
 * CW1 · El admin invita a las docentes del instituto del portal.
 *
 * El instituto del portal nace sin coordinación, así que nadie podía generar el link. Acá el admin (ADMIN_EMAILS, ya
 * verificado por quien llama) genera, lista y revoca invitaciones con las mismas reglas de la coordinación: un uso, 7 días y
 * tope de 20 vigentes por instituto. Solo institutos del portal (los que tienen `slug`).
 *
 * LA PRIVACIDAD: nunca devuelve el hash del token, y no lee cursos ni alumnos ni resultados: solo quién integra el instituto.
 * Sin `MAESTRIA_INSTITUCIONES=1` o sin la 066 devuelven «apagado» sin consultar.
 */

export type ResultadoDeInvitarComoAdmin =
  | { ok: true; token: string; venceEl: Date }
  | { ok: false; motivo: 'apagado' | 'no_existe' | 'tope' }

/** Una invitación nueva. El token sale UNA vez; en la base queda su hash. El tope y el `slug` se comprueban en la misma sentencia.
 * Ojo: el tope de 20 no se bloquea entre dos POST simultáneos (los dos leen el mismo conteo y pueden pasar de 20); es una
 * acción de admin y se acepta. */
export async function crearInvitacionDelAdmin(
  institucionId: number,
  adminId: string,
  ahora: Date = new Date(),
): Promise<ResultadoDeInvitarComoAdmin> {
  if (!(await institucionesDisponibles())) return { ok: false, motivo: 'apagado' }
  const token = nuevoTokenDeInvitacion()
  const venceEl = venceElDe(ahora)
  const filas = (await sql`
    WITH instituto AS (
      SELECT id FROM instituciones WHERE id = ${institucionId} AND slug IS NOT NULL
    ),
    vigentes AS (
      SELECT COUNT(*)::int AS n FROM invitaciones_institucion
      WHERE institucion_id = ${institucionId} AND usada_el IS NULL AND vence_el > NOW()
    ),
    nueva AS (
      INSERT INTO invitaciones_institucion (institucion_id, token_hash, creada_por, vence_el)
      SELECT i.id, ${hashDelToken(token)}, ${adminId}, ${venceEl.toISOString()}
      FROM instituto i, vigentes v
      WHERE v.n < ${MAXIMO_DE_INVITACIONES_VIGENTES}
      RETURNING id
    )
    SELECT (SELECT COUNT(*)::int FROM instituto) AS existe, (SELECT COUNT(*)::int FROM nueva) AS creada
  `) as { existe: number; creada: number }[]
  const f = filas[0]
  if (!f || Number(f.existe) === 0) return { ok: false, motivo: 'no_existe' }
  if (Number(f.creada) === 0) return { ok: false, motivo: 'tope' }
  return { ok: true, token, venceEl }
}

export interface InvitacionDelInstituto {
  id: number
  creadaEl: Date
  venceEl: Date
  estado: 'vigente' | 'vencida'
}

/** Las invitaciones sin usar del instituto, las más nuevas primero. Nunca el hash. null si está apagado. */
export async function invitacionesDelInstituto(institucionId: number, ahora: Date = new Date()): Promise<InvitacionDelInstituto[] | null> {
  if (!(await institucionesDisponibles())) return null
  const filas = (await sql`
    SELECT id, creada_el, vence_el
    FROM invitaciones_institucion
    WHERE institucion_id = ${institucionId} AND usada_el IS NULL
    ORDER BY creada_el DESC
    LIMIT 50
  `) as { id: number; creada_el: string | Date; vence_el: string | Date }[]
  return filas.map((f) => {
    const venceEl = new Date(f.vence_el)
    return {
      id: Number(f.id),
      creadaEl: new Date(f.creada_el),
      venceEl,
      estado: estadoDeInvitacion({ usadaEl: null, venceEl }, ahora) === 'vencida' ? 'vencida' : 'vigente',
    }
  })
}

/** Revoca (borra) una invitación sin usar de ese instituto (solo del portal: con `slug`, como al crearla). false si no existe, ya se usó o es de otro; null si está apagado. */
export async function revocarInvitacionDelInstituto(institucionId: number, invitacionId: number): Promise<boolean | null> {
  if (!(await institucionesDisponibles())) return null
  if (!Number.isInteger(invitacionId) || invitacionId <= 0 || invitacionId > 2_147_483_647) return false
  const filas = (await sql`
    DELETE FROM invitaciones_institucion
    WHERE id = ${invitacionId} AND institucion_id = ${institucionId} AND usada_el IS NULL
      AND EXISTS (SELECT 1 FROM instituciones WHERE id = ${institucionId} AND slug IS NOT NULL)
    RETURNING id
  `) as { id: number }[]
  return filas.length > 0
}

export interface DocenteDelInstituto {
  userId: string
  nombre: string
  rol: RolEnInstitucion
  seSumoEl: Date
}

/** Quién integra el instituto: nombre, rol y desde cuándo. Nada de sus cursos ni de sus alumnos. null si está apagado. */
export async function docentesDelInstituto(institucionId: number): Promise<DocenteDelInstituto[] | null> {
  if (!(await institucionesDisponibles())) return null
  const filas = (await sql`
    SELECT m.user_id, COALESCE(NULLIF(TRIM(u.name), ''), 'Docente') AS nombre, m.rol, m.se_sumo_el
    FROM miembros_institucion m
    JOIN users u ON u.id = m.user_id
    WHERE m.institucion_id = ${institucionId}
    ORDER BY m.rol, m.se_sumo_el
  `) as { user_id: string; nombre: string; rol: RolEnInstitucion; se_sumo_el: string | Date }[]
  return filas.map((f) => ({ userId: f.user_id, nombre: f.nombre, rol: f.rol, seSumoEl: new Date(f.se_sumo_el) }))
}
