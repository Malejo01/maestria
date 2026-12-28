import { createHmac } from 'node:crypto'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { secretoDelServidor } from '@/lib/secreto-servidor'

/**
 * EQE4 (H6) · El consumo de IA de una cuenta borrada se conserva sin la persona: sigue sumando en el tope del día y, si la misma
 * persona vuelve con el mismo email, no recupera la prueba ni los cupos.
 *
 * Lo único que la reconoce es la marca: un HMAC de su email con el secreto del servidor. No permite volver al email, pero es un dato
 * seudónimo, no anónimo: por eso va solo en las filas que un cupo todavía mira y se borra cuando la persona vuelve.
 * Si cambia AUTH_SECRET, las marcas viejas dejan de coincidir y esas personas vuelven con los cupos en cero.
 */

/** El cupo más largo mira 30 días (`DIAS_VENTANA_GRATIS`); uno más de margen. */
export const DIAS_CON_MARCA = 31

export function marcaDeCuentaBorrada(email: string, secreto: string = secretoDelServidor()): string {
  return createHmac('sha256', secreto).update(`cuenta-borrada:${email.trim().toLowerCase()}`).digest('hex')
}

/** Las sentencias que conservan el consumo, para la transacción que borra la cuenta (antes del DELETE de `users`). */
export function consultasQueConservanElConsumo(persona: { id: string; email: string | null }, ids: string[]) {
  const marca = persona.email ? marcaDeCuentaBorrada(persona.email) : null
  const consultas = [
    sql`
      UPDATE ai_usage_log
      SET user_id = NULL,
          cuenta_borrada = CASE WHEN created_at > NOW() - make_interval(days => ${DIAS_CON_MARCA}) THEN ${marca}::text END
      WHERE user_id = ANY(${ids})
    `,
    // De paso, las marcas que ya no sirven a ningún cupo.
    sql`UPDATE ai_usage_log SET cuenta_borrada = NULL WHERE cuenta_borrada IS NOT NULL AND created_at <= NOW() - make_interval(days => ${DIAS_CON_MARCA})`,
  ]
  if (marca) {
    // Con un plan pago, `plan_vence_el` es la fecha de ese plan: no se guarda (el plan se pierde).
    consultas.push(sql`
      INSERT INTO cuentas_borradas (marca, prueba_iniciada_el, prueba_vence_el)
      SELECT ${marca}, prueba_iniciada_el, CASE WHEN plan_nivel = 0 THEN plan_vence_el END
      FROM users WHERE id = ${persona.id} AND prueba_iniciada_el IS NOT NULL
      ON CONFLICT (marca) DO UPDATE
      SET prueba_iniciada_el = LEAST(cuentas_borradas.prueba_iniciada_el, EXCLUDED.prueba_iniciada_el),
          prueba_vence_el = LEAST(cuentas_borradas.prueba_vence_el, EXCLUDED.prueba_vence_el),
          borrada_el = NOW()
    `)
  }
  return consultas
}

/** Las sentencias que le devuelven a la cuenta nueva lo de la borrada, y olvidan la marca. */
export function consultasAlVolver(userId: string, marca: string) {
  return [
    sql`UPDATE ai_usage_log SET user_id = ${userId}, cuenta_borrada = NULL WHERE cuenta_borrada = ${marca}`,
    sql`
      UPDATE users u SET prueba_iniciada_el = c.prueba_iniciada_el, plan_vence_el = c.prueba_vence_el
      FROM cuentas_borradas c
      WHERE c.marca = ${marca} AND u.id = ${userId} AND u.prueba_iniciada_el IS NULL AND u.plan_nivel = 0 AND u.plan_vence_el IS NULL
    `,
    sql`DELETE FROM cuentas_borradas WHERE marca = ${marca}`,
  ]
}

/** Al crear una cuenta: si es de alguien que había borrado la suya, sigue donde estaba. Nunca lanza: no puede impedir el ingreso. */
export async function recuperarConsumoAlVolver(userId: string, email: string): Promise<void> {
  try {
    await sql.transaction(consultasAlVolver(userId, marcaDeCuentaBorrada(email)))
  } catch (error) {
    // Sin la 087 (o la 026) no hay nada que recuperar.
    if (['42P01', '42703'].includes(String((error as { code?: unknown } | null)?.code))) return
    captureRouteFailure(error, { endpoint: 'lib/consumo-de-cuentas-borradas-server', operation: 'recuperarConsumoAlVolver' })
  }
}
