import { cache } from 'react'
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound, permanentRedirect } from 'next/navigation'
import { Portada } from '@/components/portal/portada'
import { RecuperadoDelPortal } from '@/components/portal/recuperado-del-portal'
import { TraspasoDelPortal } from '@/components/portal/traspaso-del-portal'
import { getViewer } from '@/lib/auth-session'
import { ingresoEnAppDelPedido } from '@/lib/app-de-meta-server'
import { GUEST_COOKIE_NAME, verifyGuestToken } from '@/lib/guest-session'
import { cuantasParaRepasar } from '@/lib/repaso-server'
import { captureRouteFailure } from '@/lib/observability'
import { institucionesActivas, puedeVerLaCoordinacion } from '@/lib/instituciones'
import { miInstitucion } from '@/lib/instituciones-server'
import { direccionEnMinusculas } from '@/lib/portal-institucion'
import { leerPortal, materiasDelViewerEnElPortal, pedidasYaPublicadas, tieneAlgoGuardado, type MateriaEmpezadaEnElPortal } from '@/lib/portal-institucion-server'
import { PORTAL_VUELTA, TITULOS as TIT } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** C338 · Los metadatos y la página leen el portal una sola vez por pedido. */
const portalDelPedido = cache(leerPortal)

/**
 * C338 · El link que se comparte lleva el nombre del instituto. La imagen es la de `opengraph-image.tsx` y `twitter-image.tsx` de esta
 * carpeta (Next la suma sola). ux66: la vista previa le habla al alumno. Sin portal (404, apagado o lectura caída), el título de siempre.
 */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  // Si la lectura falla, la página reporta el error: acá alcanza con el título de siempre.
  const portal = await portalDelPedido(slug).catch(() => null)
  if (!portal) return { title: TIT.portal }
  const title = PORTAL_VUELTA.metaTitulo(portal.nombre)
  const description = portal.descripcion.trim() || PORTAL_VUELTA.metaDescripcion(portal.nombre)
  const vistaPrevia = PORTAL_VUELTA.ogBajada
  return {
    title,
    description,
    alternates: { canonical: `/i/${portal.slug}` },
    openGraph: { type: 'website', locale: 'es_AR', siteName: 'MaestrIA', url: `/i/${portal.slug}`, title, description: vistaPrevia },
    twitter: { card: 'summary_large_image', title, description: vistaPrevia },
  }
}

/** L56 (C680) · La coordinación vuelve a la coordinación; el resto (o si no se puede saber), a su panel. */
async function panelDe(viewer: Awaited<ReturnType<typeof getViewer>>): Promise<string> {
  if (!viewer || viewer.isGuest || viewer.role !== 'DOCENTE' || !institucionesActivas()) return '/teacher'
  try {
    return puedeVerLaCoordinacion((await miInstitucion(viewer.id))?.rol) ? '/teacher/institucion' : '/teacher'
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'mi-panel' })
    return '/teacher'
  }
}

/**
 * BV3 · La portada de un instituto: carreras → años → materias, sin cuenta. Se lee en el servidor (`leerPortal`): con el portal
 * apagado (la variable, `portal_activo` o sin la 074) o un slug que no existe es la 404 de siempre. La sesión baja en el layout.
 */
export default async function PortalDelInstitutoPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ anio?: string | string[]; carrera?: string | string[] }> }) {
  const { slug } = await params
  const consulta = await searchParams
  const { anio, carrera } = consulta
  // C610 · `/i/Instituto-Demo` va a la dirección en minúsculas, sin perder el paso.
  const enMinusculas = direccionEnMinusculas(slug, consulta)
  if (enMinusculas) permanentRedirect(enMinusculas)
  const portal = await portalDelPedido(slug)
  if (!portal) notFound()
  const viewer = await getViewer()
  const quien = viewer ? { nombre: viewer.displayName, esInvitado: viewer.isGuest, rol: viewer.role } : null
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
  // CW4 · Cuántas hay para repasar hoy en cada materia empezada (depende de la anterior). Si falla, la portada queda como siempre.
  // DB1 (C227) · «Ya está la materia que pediste»: los slugs de lo que ESTE viewer pidió y ya se publicó en este instituto.
  // DC1 (T+) · Las pedidas no dependen de las materias: corren en paralelo con la cadena materias → repaso.
  let empezadas: MateriaEmpezadaEnElPortal[] = []
  let pedidas: string[] = []
  let repasar: Record<string, number> = {}
  let practicoEnOtro = false
  if (viewer) {
    const materiasYRepaso = async () => {
      let materias: MateriaEmpezadaEnElPortal[] = []
      try {
        materias = await materiasDelViewerEnElPortal(viewer.id, portal.id)
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'materias-empezadas' })
      }
      let repaso: Record<string, number> = {}
      if (materias.length > 0) {
        try {
          repaso = Object.fromEntries(await cuantasParaRepasar(viewer.id, materias.map((m) => m.nombre)))
        } catch (error) {
          captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'repaso-por-materia' })
        }
      }
      // C604 · Sin materias acá, una invitada puede tenerlas en otro instituto o estar en un grupo. Si no se puede saber, se pregunta igual.
      let enOtroLado = false
      if (viewer.isGuest && materias.length === 0) {
        try {
          enOtroLado = await tieneAlgoGuardado(viewer.id)
        } catch (error) {
          enOtroLado = true
          captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'algo-guardado' })
        }
      }
      return { materias, repaso, enOtroLado }
    }
    const pedidasDelViewer = async () => {
      try {
        return await pedidasYaPublicadas(viewer.id, portal.id)
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/i/[slug]', operation: 'pedidas-ya-publicadas' })
        return [] as string[]
      }
    }
    const [propias, ya] = await Promise.all([materiasYRepaso(), pedidasDelViewer()])
    empezadas = propias.materias
    repasar = propias.repaso
    practicoEnOtro = propias.enOtroLado
    pedidas = ya
  }
  const miPanel = await panelDe(viewer)
  const ingresoEnApp = await ingresoEnAppDelPedido()
  const portada = <Portada ingresoEnApp={ingresoEnApp} miPanel={miPanel} portal={portal} quien={quien} viewerId={viewer?.id ?? null} paso={{ carrera: typeof carrera === 'string' ? carrera : null, anio: typeof anio === 'string' ? anio : null }} empezadas={empezadas} practicoEnOtro={practicoEnOtro} pedidas={pedidas} repasar={repasar} traspaso={traspasoPendiente ? <TraspasoDelPortal slug={slug} /> : null} recuperado={viewer && !viewer.isGuest ? <RecuperadoDelPortal slug={slug} /> : null} />
  return portada
}
