import type { Metadata } from 'next'
import { tituloDelPanel } from '@/lib/titulos'
import { PanelDelDocente } from '@/components/docente/panel-del-docente'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { cursosDisponibles, sugerenciasDeMisCursos } from '@/lib/cursos-institucion-server'
import { leerEstaSemana, type EstaSemana } from '@/lib/esta-semana-server'
import { esSeccionDocente, SECCION_DOCENTE_POR_DEFECTO } from '@/lib/navegacion'
import { miInstitucion } from '@/lib/instituciones-server'

export const dynamic = 'force-dynamic'

/** BD11 · «Hoy», «Mis alumnos», «Mis cursos»… según la sección de la URL. Sin nombres de personas. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const q = await searchParams
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  return { title: tituloDelPanel(uno(q.seccion), uno(q.vista)) }
}

/** EQB7.1 · Lo que el cliente lee de la URL para saber que está en «Hoy» (use-panel-docente.ts: seccionDeLaBarra). */
function estaEnHoy(q: Record<string, string | string[] | undefined>): boolean {
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const seccion = uno(q.seccion)
  if (esSeccionDocente(seccion)) return seccion === 'hoy'
  if (uno(q.vista) === 'grupos' || uno(q.vista) === 'alumnos' || uno(q.agregar) === '1') return false
  return SECCION_DOCENTE_POR_DEFECTO === 'hoy'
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
 * EQB7.1: en «Hoy», «Esta semana» se lee acá también (a la par del plan) y el panel
 * no la pide al montar; la sigue refrescando `/api/teacher/esta-semana`. Los demás datos
 * (materias, tareas, los primeros pasos) siguen llegando por consulta del navegador; la presentación y el estado están en
 * components/docente/panel-del-docente.tsx y use-panel-docente.ts.
 */
export default async function TeacherPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const hoy = estaEnHoy(await searchParams)
  let planInicial: PlanDelPanel | undefined
  let estaSemanaInicial: EstaSemana | undefined
  let cursosDelInstituto = false
  let sugerenciasVencidas: { cursoId: number; curso: string }[] = []
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && viewer.role === 'DOCENTE') {
      // EQB7.1 · «Esta semana» (lo más grande de «Hoy») se lee acá, a la par del plan, y llega ya en el HTML. Si falla, el panel la pide como antes.
      const semana = hoy
        ? leerEstaSemana(viewer.id).then(
            (datos) => JSON.parse(JSON.stringify(datos)) as EstaSemana,
            (error) => {
              captureRouteFailure(error, { endpoint: '/teacher', operation: 'esta-semana-inicial' })
              return undefined
            },
          )
        : Promise.resolve(undefined)
      ;[planInicial, estaSemanaInicial] = await Promise.all([planDelPanel(viewer.id, viewer.email).then((p) => p as PlanDelPanel), semana])
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
  }
  // BZ5: el acceso a «Cursos del instituto» es opcional: sin las llaves, sin la 076, sin ser docente de un instituto o si la lectura falla, no aparece.
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && viewer.role === 'DOCENTE' && (await cursosDisponibles())) {
      cursosDelInstituto = (await miInstitucion(viewer.id))?.rol === 'docente'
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
  return <PanelDelDocente planInicial={planInicial} estaSemanaInicial={estaSemanaInicial} cursosDelInstituto={cursosDelInstituto} sugerenciasVencidas={sugerenciasVencidas} />
}
