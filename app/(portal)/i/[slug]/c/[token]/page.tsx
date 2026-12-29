import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { SumarseAlCurso } from '@/components/portal/sumarse-al-curso'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerPortal } from '@/lib/portal-institucion-server'
import { cursoAnteriorDe, cursoDelLink, cursosDisponibles, materiaEnElCurso } from '@/lib/cursos-institucion-server'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * El token del link vale como contraseña mientras no venza ni se renueve: la página no lo manda como `Referer` a nadie (ni a Google
 * al entrar, ni a un link que el instituto ponga). Sin título que lo lleve.
 */
export const metadata: Metadata = { title: T.sumarse.titulo, referrer: 'no-referrer', robots: { index: false, follow: false } }

/**
 * BZ2 · `/i/<slug>/c/<token>` — el link de un curso del instituto. Sin cuenta (o con un invitado): «Guardá tu progreso con Google para
 * sumarte». Con cuenta: «Sumarte a {curso} con {docente}». Link vencido, renovado, de un curso cerrado o inexistente, y sin las llaves
 * o sin la 076: la 404 de siempre. NO depende de `portal_activo`: el curso no necesita la portada.
 */
export default async function CursoDelInstitutoPage({ params }: { params: Promise<{ slug: string; token: string }> }) {
  const { slug, token } = await params
  if (!(await cursosDisponibles())) notFound()
  const curso = await cursoDelLink(slug, token)
  if (!curso) notFound()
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
  return <SumarseAlCurso conPortal={conPortal} slug={slug} token={token} curso={curso.nombre} materia={curso.programa} docente={estado === 'sin_cuenta' ? '' : curso.docente} instituto={curso.institucion} estado={materiaId !== null ? 'ya_esta' : estado} materiaId={materiaId} cursoAnterior={cursoAnterior} />
}
