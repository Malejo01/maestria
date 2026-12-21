import { notFound } from 'next/navigation'
import { Portada } from '@/components/portal/portada'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerPortal, materiasDelViewerEnElPortal, type MateriaEmpezadaEnElPortal } from '@/lib/portal-institucion-server'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.portal }

export const dynamic = 'force-dynamic'

/**
 * BV3 · La portada de un instituto: carreras → años → materias, sin cuenta. Se lee en el servidor (`leerPortal`): con el portal
 * apagado (la variable, `portal_activo` o sin la 074) o un slug que no existe es la 404 de siempre. La sesión baja en el layout.
 */
export default async function PortalDelInstitutoPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const portal = await leerPortal(slug)
  if (!portal) notFound()
  const viewer = await getViewer()
  const quien = viewer ? { nombre: viewer.displayName, esInvitado: viewer.isGuest } : null
  // BY5 · «Seguí con…»: solo las materias de este viewer en este instituto. Si falla, la portada queda como siempre.
  let empezadas: MateriaEmpezadaEnElPortal[] = []
  if (viewer) {
    try {
      empezadas = await materiasDelViewerEnElPortal(viewer.id, portal.id)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'materias-empezadas' })
    }
  }
  return <Portada portal={portal} quien={quien} empezadas={empezadas} />
}
