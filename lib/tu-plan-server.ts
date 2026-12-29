import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { pagoVencido } from '@/lib/pagos'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { tuPlan, type TuPlan } from '@/lib/tu-plan'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * EQE7.1 (K14) · ¿Hay un pago del plan que Mercado Pago ya informó y todavía no se acreditó? La fila de `pagos` nace «pendiente» apenas se
 * toca «Pagar»: sin `mp_payment_id` nadie pagó nada, y decir «en revisión» sería mentira. Pasados los días para pagar tampoco se muestra
 * (`pagoVencido`), salvo que esté para revisar.
 */
async function hayPagoEnRevision(userId: string, ahora: Date): Promise<boolean> {
  try {
    const filas = (await sql`
      SELECT estado, creado_el, detalle ->> 'revisar' AS revisar
      FROM pagos
      WHERE user_id = ${userId} AND estado = 'pendiente' AND mp_payment_id IS NOT NULL AND plan IN ('particular', 'aula')
      ORDER BY creado_el DESC
      LIMIT 5
    `) as { estado: string; creado_el: string; revisar: string | null }[]
    return filas.some((f) => !pagoVencido({ estado: f.estado, creadoEl: f.creado_el, revisar: f.revisar }, ahora))
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/tu-plan-server', operation: 'pago-en-revision' })
    return false
  }
}

/** Lo de la docente para su «Mi cuenta». Con la lectura caída, `plan` es null y la sección no aparece (nunca dice un plan que no es). */
export async function leerTuPlan(userId: string, email: string | null, ahora: Date = new Date()): Promise<{ plan: TuPlan | null; enRevision: boolean }> {
  const [panel, enRevision] = await Promise.all([planDelPanel(userId, email), hayPagoEnRevision(userId, ahora)])
  return { plan: tuPlan(panel.plan), enRevision }
}
