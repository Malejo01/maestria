import type { Metadata } from 'next'
import { tituloDelPanel } from '@/lib/titulos'
import { PanelDelDocente } from '@/components/docente/panel-del-docente'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { cursosDisponibles, sugerenciasDeMisCursos } from '@/lib/cursos-institucion-server'
import { leerEstaSemana, type EstaSemana } from '@/lib/esta-semana-server'
import { seccionDocenteDeLaUrl } from '@/lib/navegacion'
import { miInstitucion } from '@/lib/instituciones-server'

export const dynamic = 'force-dynamic'

/** BD11 · «Hoy», «Mis alumnos», «Mis cursos»… según la sección de la URL. Sin nombres de personas. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const q = await searchParams
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  return { title: tituloDelPanel(uno(q.seccion), uno(q.vista)) }
}

/** EQB7.1b · Lo más que se espera a «Esta semana» en el servidor: pasado el tope el panel la pide desde el navegador, como antes. */
const TOPE_DE_ESTA_SEMANA_MS = 4000

/** Lee «Esta semana» con tope. Pasarse del tope devuelve `undefined` sin avisar a Sentry; un error sí se avisa. */
async function estaSemanaConTope(teacherId: string): Promise<EstaSemana | undefined> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const tope = new Promise<undefined>((resolver) => {
    reloj = setTimeout(() => resolver(undefined), TOPE_DE_ESTA_SEMANA_MS)
  })
  try {
    const datos = await Promise.race([leerEstaSemana(teacherId), tope])
    return datos === undefined ? undefined : (JSON.parse(JSON.stringify(datos)) as EstaSemana)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'esta-semana-inicial' })
    return undefined
  } finally {
    clearTimeout(reloj)
  }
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
 * EQB7.1: en «Hoy», «Esta semana» se lee acá también (a la par del plan y de lo del instituto, con un tope de 4 s) y el panel
 * no la pide al montar; la sigue refrescando `/api/teacher/esta-semana`. Los demás datos
 * (materias, tareas, los primeros pasos) siguen llegando por consulta del navegador; la presentación y el estado están en
 * components/docente/panel-del-docente.tsx y use-panel-docente.ts.
 */
export default async function TeacherPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const hoy = seccionDocenteDeLaUrl(uno(q.seccion), uno(q.vista), uno(q.agregar)) === 'hoy'
  let planInicial: PlanDelPanel | undefined
  let estaSemanaInicial: EstaSemana | undefined
  let cursosDelInstituto = false
  let sugerenciasVencidas: { cursoId: number; curso: string }[] = []
  let viewer: Awaited<ReturnType<typeof getViewer>> = null
  try {
    viewer = await getViewer()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
  }
  const docente = viewer && !viewer.isGuest && viewer.role === 'DOCENTE' ? viewer : null
  if (docente) {
    // EQB7.1b · El plan, «Esta semana» y lo del instituto no dependen entre sí: corren juntos (cada uno con su propio manejo de fallas).
    const leerPlanYSemana = async (): Promise<{ plan?: PlanDelPanel; semana?: EstaSemana }> => {
      try {
        const [plan, semana] = await Promise.all([planDelPanel(docente.id, docente.email).then((p) => p as PlanDelPanel), hoy ? estaSemanaConTope(docente.id) : Promise.resolve(undefined)])
        return { plan, semana }
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
        return {}
      }
    }
    // BZ5: el acceso a «Cursos del instituto» es opcional: sin las llaves, sin la 076, sin ser docente de un instituto o si la lectura falla, no aparece.
    const leerInstituto = async (): Promise<{ cursos: boolean; vencidas: { cursoId: number; curso: string }[] }> => {
      let cursos = false
      let vencidas: { cursoId: number; curso: string }[] = []
      try {
        if (!(await cursosDisponibles())) return { cursos, vencidas }
        cursos = (await miInstitucion(docente.id))?.rol === 'docente'
        // CR2: las sugerencias que vencieron en los últimos 7 días (con el nombre del curso). Si falla, queda el acceso de siempre.
        if (cursos) {
          try {
            const ahora = new Date()
            const desde = ahora.getTime() - 7 * 24 * 60 * 60 * 1000
            const estados = await sugerenciasDeMisCursos(docente.id, ahora)
            vencidas = [...estados.entries()]
              .filter(([, e]) => e.estado === 'vencida' && new Date(e.vencioEl).getTime() >= desde)
              .map(([cursoId, e]) => ({ cursoId, curso: e.curso }))
          } catch (error) {
            captureRouteFailure(error, { endpoint: '/teacher', operation: 'sugerencias-vencidas' })
          }
        }
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/teacher', operation: 'cursos-del-instituto' })
      }
      return { cursos, vencidas }
    }
    const [leidoPlan, leidoInstituto] = await Promise.all([leerPlanYSemana(), leerInstituto()])
    planInicial = leidoPlan.plan
    estaSemanaInicial = leidoPlan.semana
    cursosDelInstituto = leidoInstituto.cursos
    sugerenciasVencidas = leidoInstituto.vencidas
  }
  return <PanelDelDocente planInicial={planInicial} estaSemanaInicial={estaSemanaInicial} cursosDelInstituto={cursosDelInstituto} sugerenciasVencidas={sugerenciasVencidas} />
}
