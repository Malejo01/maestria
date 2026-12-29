import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { slugDeInstitutoValido } from '@/lib/portal-institucion'
import { portalDisponible } from '@/lib/portal-institucion-server'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

export type PortalDeLaCoordinacion = { publicado: true; slug: string } | { publicado: false }

/** C605 · El portal del instituto para su coordinación, con las mismas dos llaves que la portada pública. null: no se pudo leer. */
export async function portalDeLaCoordinacion(institucionId: number): Promise<PortalDeLaCoordinacion | null> {
  try {
    if (!(await portalDisponible())) return { publicado: false }
    const [fila] = (await sql`
      SELECT slug FROM instituciones WHERE id = ${institucionId} AND portal_activo = TRUE LIMIT 1
    `) as { slug: string | null }[]
    const slug = String(fila?.slug ?? '')
    return slugDeInstitutoValido(slug) ? { publicado: true, slug } : { publicado: false }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/portal-de-la-coordinacion-server', operation: 'portalDeLaCoordinacion' })
    return null
  }
}

/**
 * L56 (C678) · Lo que hay en su portal (con el mismo filtro que la portada) y lo que le pidieron y sigue en revisión. null: sin la 071/074 o si no
 * se pudo leer. Solo cuenta programas: nada de quién los pidió.
 */
export async function materiasDelPortal(institucionId: number): Promise<{ publicadas: number; pedidas: number } | null> {
  try {
    const [f] = (await sql`
      SELECT COUNT(*) FILTER (WHERE estado = 'publicado' AND slug IS NOT NULL)::int AS publicadas,
             COUNT(*) FILTER (WHERE estado = 'borrador' AND jsonb_typeof(perfil -> 'pedidoDeAlumno') = 'object')::int AS pedidas
      FROM programas_compartidos
      WHERE institucion_id = ${institucionId}
    `) as { publicadas: number; pedidas: number }[]
    return { publicadas: Number(f?.publicadas ?? 0), pedidas: Number(f?.pedidas ?? 0) }
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/portal-de-la-coordinacion-server', operation: 'materiasDelPortal' })
    return null
  }
}
