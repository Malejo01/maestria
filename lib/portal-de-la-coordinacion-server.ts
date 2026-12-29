import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { slugDeInstitutoValido } from '@/lib/portal-institucion'
import { portalDisponible } from '@/lib/portal-institucion-server'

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
