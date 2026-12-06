import { PanelDelDocente } from '@/components/docente/panel-del-docente'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { planDelPanel } from '@/lib/plan-del-panel-server'

export const dynamic = 'force-dynamic'

/**
 * El panel del docente. AQ1: el plan se lee acá, en el servidor, y la pantalla
 * llega con los avisos y los accesos de «Hoy» ya dibujados en el HTML. Antes la
 * página era toda del navegador: dibujaba un esqueleto, esperaba a bajar y
 * ejecutar el JavaScript y a que volviera `/api/teacher/plan`, y recién ahí
 * aparecía el contenido (LCP 5,7 s en un celular). Si la lectura falla, el
 * panel cae al camino de siempre (pedir el plan desde el navegador).
 *
 * Los demás datos (materias, tareas, la semana, los primeros pasos) siguen
 * llegando por consulta del navegador; la presentación y el estado están en
 * components/docente/panel-del-docente.tsx y use-panel-docente.ts.
 */
export default async function TeacherPage() {
  let planInicial: PlanDelPanel | undefined
  try {
    const viewer = await getViewer()
    if (viewer && !viewer.isGuest && viewer.role === 'DOCENTE') {
      planInicial = (await planDelPanel(viewer.id, viewer.email)) as PlanDelPanel
    }
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
  }
  return <PanelDelDocente planInicial={planInicial} />
}
