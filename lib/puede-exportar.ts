import { pedirJson } from '@/lib/pedir-json'
import { MENSAJE_CON_UN_PLAN, type ResumenDelPlan } from '@/lib/planes'
import { PLANES_GRATIS } from '@/lib/textos'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'

/** L43 · C560: para avisar en la opción. Con el plan sin leer no dice nada; quién exporta lo decide `puedeExportarAMoodle`. */
export function moodleConPlanPago(datos: PlanDelPanel | null, materiaId: number): boolean {
  if (!datos?.plan || datos.sinPlan?.materias.includes(materiaId)) return false
  return datos.plan.permiteImprimirYMoodle === false
}

/**
 * Ronda T · B1 — En el plan gratis no hay exportación a Moodle (ni informe
 * para imprimir). La exportación se arma en el navegador, así que el control
 * es de interfaz: se pregunta el plan antes de descargar. Si no se puede
 * saber (la lectura falla), se deja exportar: la válvula de siempre.
 */
export async function puedeExportarAMoodle(materiaId?: number): Promise<boolean> {
  const res = await pedirJson<{ plan: ResumenDelPlan; sinPlan?: { materias: number[] } }>('/api/teacher/plan')
  if (!('data' in res)) return true
  // L40-c: lo de un curso del instituto se exporta aunque el plan personal no lo incluya.
  if (materiaId !== undefined && res.data.sinPlan?.materias.includes(materiaId)) return true
  return res.data.plan?.permiteImprimirYMoodle !== false
}

/** L59 (K13) · El aviso de «Mis tareas» si el plan no incluye Moodle; null si se puede exportar. El servidor lo vuelve a mirar. */
export async function avisoSinMoodle(materiaId?: number): Promise<{ title: string; description: string } | null> {
  return (await puedeExportarAMoodle(materiaId)) ? null : { title: MENSAJE_CON_UN_PLAN, description: PLANES_GRATIS.verPlanes }
}
