import type { Metadata } from 'next'
import { tituloDelPanel } from '@/lib/titulos'
import { PanelDelDocente } from '@/components/docente/panel-del-docente'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { cursosDisponibles, sugerenciasDeMisCursos } from '@/lib/cursos-institucion-server'
import { puedeDarCursos } from '@/lib/instituciones'
import { miInstitucion } from '@/lib/instituciones-server'

export const dynamic = 'force-dynamic'

/** BD11 · «Hoy», «Mis alumnos», «Mis cursos»… según la sección de la URL. Sin nombres de personas. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const q = await searchParams
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  return { title: tituloDelPanel(uno(q.seccion), uno(q.vista)) }
}

/**
 * El panel del docente. AQ1: el plan se lee acá, en el servidor, y la pantalla
 * llega con los avisos y los accesos de «Hoy» ya dibujados en el HTML. Antes la
 * página era toda del navegador: dibujaba un esqueleto, esperaba a bajar y
 * ejecutar el JavaScript y a que volviera `/api/teacher/plan`, y recién ahí
 * aparecía el contenido (LCP 5,7 s en un celular). Sin sesión de docente, el
 * panel pide el plan desde el navegador; si la lectura del plan falla, se usa
 * el mismo respaldo «exento» que ya tenía `GET /api/teacher/plan`.
 *
 * Los demás datos (materias, tareas, la semana, los primeros pasos) siguen
 * llegando por consulta del navegador; la presentación y el estado están en
 * components/docente/panel-del-docente.tsx y use-panel-docente.ts.
 */
export default async function TeacherPage() {
  let planInicial: PlanDelPanel | undefined
  let cursosDelInstituto = false
  let sugerenciasVencidas: { cursoId: number; curso: string }[] = []
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && viewer.role === 'DOCENTE') {
      planInicial = (await planDelPanel(viewer.id, viewer.email)) as PlanDelPanel
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
  }
  // BZ5: el acceso a «Cursos del instituto» es opcional: sin las llaves, sin la 076, sin integrar un instituto (docente o coordinación, E11) o si la lectura falla, no aparece.
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && viewer.role === 'DOCENTE' && (await cursosDisponibles())) {
      cursosDelInstituto = puedeDarCursos((await miInstitucion(viewer.id))?.rol)
      // CR2: las sugerencias que vencieron en los últimos 7 días (con el nombre del curso). Si falla, queda el acceso de siempre.
      if (cursosDelInstituto) {
        try {
          const ahora = new Date()
          const desde = ahora.getTime() - 7 * 24 * 60 * 60 * 1000
          const estados = await sugerenciasDeMisCursos(viewer.id, ahora)
          sugerenciasVencidas = [...estados.entries()]
            .filter(([, e]) => e.estado === 'vencida' && new Date(e.vencioEl).getTime() >= desde)
            .map(([cursoId, e]) => ({ cursoId, curso: e.curso }))
        } catch (error) {
          captureRouteFailure(error, { endpoint: '/teacher', operation: 'sugerencias-vencidas' })
        }
      }
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'cursos-del-instituto' })
  }
  return <PanelDelDocente planInicial={planInicial} cursosDelInstituto={cursosDelInstituto} sugerenciasVencidas={sugerenciasVencidas} />
}
