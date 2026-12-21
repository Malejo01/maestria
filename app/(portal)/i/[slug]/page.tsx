import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { Portada } from '@/components/portal/portada'
import { RecuperadoDelPortal } from '@/components/portal/recuperado-del-portal'
import { TraspasoDelPortal } from '@/components/portal/traspaso-del-portal'
import { getViewer } from '@/lib/auth-session'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { cuantasParaRepasar } from '@/lib/repaso-server'
import { captureRouteFailure } from '@/lib/observability'
import { leerPortal, materiasDelViewerEnElPortal, pedidasYaPublicadas, type MateriaEmpezadaEnElPortal } from '@/lib/portal-institucion-server'
import { TITULOS as TIT } from '@/lib/textos'

export const metadata = { title: TIT.portal }

export const dynamic = 'force-dynamic'

/**
 * BV3 · La portada de un instituto: carreras → años → materias, sin cuenta. Se lee en el servidor (`leerPortal`): con el portal
 * apagado (la variable, `portal_activo` o sin la 074) o un slug que no existe es la 404 de siempre. La sesión baja en el layout.
 */
export default async function PortalDelInstitutoPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ anio?: string | string[]; carrera?: string | string[] }> }) {
  const { slug } = await params
  const { anio, carrera } = await searchParams
  const portal = await leerPortal(slug)
  if (!portal) notFound()
  const viewer = await getViewer()
  const quien = viewer ? { nombre: viewer.displayName, esInvitado: viewer.isGuest } : null
  // CX1 · Una cuenta con la cookie de OTRO invitado vigente tiene un traspaso pendiente (como en `/aulas`): solo se LEE la cookie, lo escribe
  // el POST del navegador. Sin cuenta o sin cookie no se lee nada más: la portada anónima no cambia.
  let traspasoPendiente = false
  if (viewer && !viewer.isGuest) {
    try {
      const invitadoId = await verifyGuestToken((await cookies()).get(GUEST_COOKIE_NAME)?.value)
      traspasoPendiente = Boolean(invitadoId && invitadoId !== viewer.id)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'traspaso-pendiente' }) // sin saberlo, la portada sale como siempre
    }
  }
  // BY5 · «Seguí con…»: solo las materias de este viewer en este instituto. Si falla, la portada queda como siempre.
  let empezadas: MateriaEmpezadaEnElPortal[] = []
  if (viewer) {
    try {
      empezadas = await materiasDelViewerEnElPortal(viewer.id, portal.id)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'materias-empezadas' })
    }
  }
  // DB1 (C227) · «Ya está la materia que pediste»: los slugs de lo que ESTE viewer pidió y ya se publicó en este instituto. Solo con viewer;
  // si falla, la portada queda como siempre.
  let pedidas: string[] = []
  if (viewer) {
    try {
      pedidas = await pedidasYaPublicadas(viewer.id, portal.id)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'pedidas-ya-publicadas' })
    }
  }
  // CW4 · Cuántas hay para repasar hoy en cada materia empezada. Solo con viewer y materias; si falla, la portada queda como siempre.
  let repasar: Record<string, number> = {}
  if (viewer && empezadas.length > 0) {
    try {
      repasar = Object.fromEntries(await cuantasParaRepasar(viewer.id, empezadas.map((m) => m.nombre)))
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'repaso-por-materia' })
    }
  }
  const portada = <Portada portal={portal} quien={quien} paso={{ carrera: typeof carrera === 'string' ? carrera : null, anio: typeof anio === 'string' ? anio : null }} empezadas={empezadas} pedidas={pedidas} repasar={repasar} recuperado={viewer && !viewer.isGuest ? <RecuperadoDelPortal slug={slug} /> : null} />
  if (!traspasoPendiente) return portada
  return (
    <>
      <TraspasoDelPortal slug={slug} />
      {portada}
    </>
  )
}
