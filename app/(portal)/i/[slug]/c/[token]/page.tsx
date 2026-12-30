import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { SumarseAlCurso } from '@/components/portal/sumarse-al-curso'
import { getViewer } from '@/lib/auth-session'
import { ingresoEnAppDelPedido } from '@/lib/app-de-meta-server'
import { captureRouteFailure } from '@/lib/observability'
import { invitadoYaPractico } from '@/lib/practica-de-invitado-server'
import { cursoCerradoDelLink, materiaDelCursoCerrado } from '@/lib/curso-cerrado-server'
import { leerPortal, nombreDelPortal } from '@/lib/portal-institucion-server'
import { cursoAnteriorDe, cursoDelLink, cursosDisponibles, materiaEnElCurso } from '@/lib/cursos-institucion-server'
import { CURSOS_INSTITUTO as T, PORTAL_VUELTA } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * El token del link vale como contraseña mientras no venza ni se renueve: la página no lo manda como `Referer` a nadie (ni a Google
 * al entrar, ni a un link que el instituto ponga). Sin título que lo lleve.
 */
// La vista previa propia (la de la portada dice «Sin cuenta», y este link pide Google). La imagen sale de una ruta sin el token.
export async function generateMetadata({ params }: { params: Promise<{ slug: string; token: string }> }): Promise<Metadata> {
  const { slug } = await params
  // Solo el nombre del instituto (es público, como su portada). Si no se puede leer, el título de siempre.
  let instituto: string | null = null
  try {
    instituto = await nombreDelPortal(slug)
  } catch {
    /* sin el nombre, el título de siempre */
  }
  const vista = { title: instituto ? PORTAL_VUELTA.ogTituloDelCurso(instituto) : T.sumarse.titulo, description: PORTAL_VUELTA.ogBajadaDelCurso }
  const images = [{ url: `/i/${encodeURIComponent(slug)}/imagen-del-curso`, width: 1200, height: 630, alt: PORTAL_VUELTA.ogSinInstituto }]
  return {
    title: T.sumarse.titulo,
    referrer: 'no-referrer',
    robots: { index: false, follow: false },
    openGraph: { type: 'website', locale: 'es_AR', siteName: 'MaestrIA', ...vista, images },
    twitter: { card: 'summary_large_image', ...vista, images },
  }
}

/**
 * BZ2 · `/i/<slug>/c/<token>` — el link de un curso del instituto. Sin cuenta (o con un invitado): «Guardá tu progreso con Google para
 * sumarte». Con cuenta: «Sumarte a {curso} con {docente}». Link vencido, renovado, de un curso cerrado o inexistente, y sin las llaves
 * o sin la 076: la 404 de siempre. NO depende de `portal_activo`: el curso no necesita la portada.
 */
export default async function CursoDelInstitutoPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params
  if (!(await cursosDisponibles())) notFound()
  const curso = await cursoDelLink(slug, token)
  // L54 (C662): el link de un curso cerrado le dice que se cerró a quien era de él; a cualquier otro, la 404 de siempre.
  if (!curso) return elLinkNoSirve(slug, token)
  const viewer = await getViewer()
  const estado = !viewer || viewer.isGuest ? 'sin_cuenta' : viewer.id === curso.docenteId ? 'propio' : 'con_cuenta'
  // Si ya está en otro curso de este programa, se le avisa que sumarse lo deja. Es un aviso: si falla, la pantalla sigue sin él.
  let cursoAnterior: string | null = null
  // BZ5 (P1-3): si ya está en ESTE curso, la pantalla lo dice y lleva a su materia. Es un aviso: si falla, sigue la pantalla de sumarse.
  let materiaId: number | null = null
  if (estado === 'con_cuenta' && viewer) {
    try {
      materiaId = await materiaEnElCurso(viewer.id, curso.id)
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'portal-del-curso', operation: 'materia-en-el-curso' })
    }
    if (materiaId === null) {
      try {
        cursoAnterior = await cursoAnteriorDe(viewer.id, curso.programaId, curso.id)
      } catch (error) {
        captureRouteFailure(error, { endpoint: 'portal-del-curso', operation: 'curso-anterior' })
      }
    }
  }
  // C608: «Ver las materias sin sumarte», solo si la portada está prendida. Si no se puede saber, no se ofrece.
  let conPortal = false
  if (estado === 'sin_cuenta') {
    try {
      conPortal = Boolean(await leerPortal(slug))
    } catch (error) {
      captureRouteFailure(error, { endpoint: 'portal-del-curso', operation: 'portal-activo' })
    }
  }
  // L66: en «sin cuenta» nadie está todavía en el curso; solo falta saber si este navegador ya practicó.
  const conPractica = estado === 'sin_cuenta' && viewer ? await invitadoYaPractico(viewer.id) : false
  const ingresoEnApp = estado === 'sin_cuenta' ? await ingresoEnAppDelPedido() : null
  return <SumarseAlCurso ingresoEnApp={ingresoEnApp} conPortal={conPortal} conPractica={conPractica} slug={slug} token={token} curso={curso.nombre} materia={curso.programa} docente={estado === 'sin_cuenta' ? '' : curso.docente} instituto={curso.institucion} estado={materiaId !== null ? 'ya_esta' : estado} materiaId={materiaId} cursoAnterior={cursoAnterior} />
}

/** El link no sirve. Solo si era de un curso cerrado Y quien mira era de ese curso se lo dice; a cualquier otro, la 404 de siempre. */
async function elLinkNoSirve(slug: string, token: string) {
  const cursoId = await cursoCerradoDelLink(slug, token)
  if (cursoId === null) notFound()
  const viewer = await getViewer()
  const materiaId = viewer && !viewer.isGuest ? await materiaDelCursoCerrado(viewer.id, cursoId) : null
  if (materiaId === null) notFound()
  return (
    <div className="w-full max-w-md" data-curso-cerrado>
      <EstadoVacio
        nivel="h1"
        titulo={T.cerrado.titulo}
        detalle={T.cerrado.detalle}
        accion={
          <Boton variante="principal" asChild>
            <Link href={`/autodidacta/${materiaId}`}>{T.sumarse.irAMiMateria}</Link>
          </Boton>
        }
      />
    </div>
  )
}
