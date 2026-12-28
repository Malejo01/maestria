import { createHmac } from 'node:crypto'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { secretoDelServidor } from '@/lib/secreto-servidor'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * EQE4 (H6) · El consumo de IA de una cuenta borrada se conserva sin la persona: sigue sumando en el tope del día y, si la misma
 * persona vuelve con el mismo email, no recupera la prueba ni los cupos.
 *
 * Lo único que la reconoce es la marca: un HMAC de su email con el secreto del servidor. No permite volver al email, pero es un dato
 * seudónimo, no anónimo: por eso va solo en las filas que un cupo todavía mira y se borra a los 31 días o cuando la persona vuelve.
 * La de quien ya usó la prueba no tiene plazo: dura hasta que vuelve.
 * Si cambia AUTH_SECRET, las marcas viejas dejan de coincidir y esas personas vuelven con los cupos en cero.
 */

/** El cupo más largo mira 30 días (`DIAS_VENTANA_GRATIS`); uno más de margen. */
export const DIAS_CON_MARCA = 31

export function marcaDeCuentaBorrada(email: string, secreto: string = secretoDelServidor()): string {
  return createHmac('sha256', secreto).update(`cuenta-borrada:${email.trim().toLowerCase()}`).digest('hex')
}

/** Un uso del básico del mes de una materia del instituto (lo lee y lo escribe `lib/autodidacta-server.ts`). */
export interface UsoDelBasico {
  programa_compartido_id: number
  tipo: string
  creado_el: string
}

/** Las marcas que ya no sirven a ningún cupo: el consumo queda, la marca no. */
const consultasDeLimpieza = () => [
  sql`UPDATE ai_usage_log SET cuenta_borrada = NULL WHERE cuenta_borrada IS NOT NULL AND created_at <= NOW() - make_interval(days => ${DIAS_CON_MARCA})`,
  sql`DELETE FROM practicas_extra WHERE cuenta_borrada IS NOT NULL AND creada_el <= NOW() - make_interval(days => ${DIAS_CON_MARCA})`,
  // La prueba se conserva sin plazo (una por persona); los usos del básico, lo que dura el mes.
  sql`UPDATE cuentas_borradas SET usos_del_basico = '[]'::jsonb WHERE usos_del_basico <> '[]'::jsonb AND borrada_el <= NOW() - make_interval(days => ${DIAS_CON_MARCA})`,
  sql`DELETE FROM cuentas_borradas WHERE prueba_iniciada_el IS NULL AND usos_del_basico = '[]'::jsonb`,
]

/** Las sentencias que conservan el consumo, para la transacción que borra la cuenta (antes del DELETE de `users`). */
export function consultasQueConservanElConsumo(persona: { id: string; email: string | null }, ids: string[], usosDelBasico: UsoDelBasico[] = []) {
  const marca = persona.email ? marcaDeCuentaBorrada(persona.email) : null
  const consultas = [
    sql`
      UPDATE ai_usage_log
      SET user_id = NULL,
          cuenta_borrada = CASE WHEN created_at > NOW() - make_interval(days => ${DIAS_CON_MARCA}) THEN ${marca}::text END
      WHERE user_id = ANY(${ids})
    `,
    // Una práctica extra solo sirve para contar su tope de 30 días: sin marca o más vieja, no queda.
    sql`DELETE FROM practicas_extra WHERE user_id = ANY(${ids}) AND (${marca}::text IS NULL OR creada_el <= NOW() - make_interval(days => ${DIAS_CON_MARCA}))`,
    sql`UPDATE practicas_extra SET user_id = NULL, cuenta_borrada = ${marca} WHERE user_id = ANY(${ids})`,
    ...consultasDeLimpieza(),
  ]
  if (marca) {
    // Con un plan pago, `plan_vence_el` es la fecha de ese plan: no se guarda (el plan se pierde).
    consultas.push(sql`
      INSERT INTO cuentas_borradas (marca, prueba_iniciada_el, prueba_vence_el, usos_del_basico)
      SELECT ${marca}, prueba_iniciada_el, CASE WHEN plan_nivel = 0 AND prueba_iniciada_el IS NOT NULL THEN plan_vence_el END, ${JSON.stringify(usosDelBasico)}::jsonb
      FROM users WHERE id = ${persona.id} AND (prueba_iniciada_el IS NOT NULL OR ${usosDelBasico.length > 0}::boolean)
      ON CONFLICT (marca) DO UPDATE
      SET prueba_iniciada_el = LEAST(cuentas_borradas.prueba_iniciada_el, EXCLUDED.prueba_iniciada_el),
          prueba_vence_el = LEAST(cuentas_borradas.prueba_vence_el, EXCLUDED.prueba_vence_el),
          usos_del_basico = cuentas_borradas.usos_del_basico || EXCLUDED.usos_del_basico,
          borrada_el = NOW()
    `)
  }
  return consultas
}

/** Las sentencias que le devuelven a la cuenta nueva lo de la borrada, y olvidan la marca (salvo la del básico, que se lee al sumarse a la materia). */
export function consultasAlVolver(userId: string, marca: string) {
  return [
    sql`UPDATE ai_usage_log SET user_id = ${userId}, cuenta_borrada = NULL WHERE cuenta_borrada = ${marca}`,
    sql`UPDATE practicas_extra SET user_id = ${userId}, cuenta_borrada = NULL WHERE cuenta_borrada = ${marca}`,
    sql`
      UPDATE users u SET prueba_iniciada_el = c.prueba_iniciada_el, plan_vence_el = c.prueba_vence_el
      FROM cuentas_borradas c
      WHERE c.marca = ${marca} AND c.prueba_iniciada_el IS NOT NULL AND u.id = ${userId} AND u.prueba_iniciada_el IS NULL AND u.plan_nivel = 0 AND u.plan_vence_el IS NULL
    `,
    // La fecha se olvida solo si la cuenta ya tiene la suya (no si hoy no se le pudo pasar). La fila entera se va en la limpieza de abajo si no quedan usos del básico.
    sql`UPDATE cuentas_borradas SET prueba_iniciada_el = NULL, prueba_vence_el = NULL
      WHERE marca = ${marca} AND EXISTS (SELECT 1 FROM users WHERE id = ${userId} AND prueba_iniciada_el IS NOT NULL)`,
    ...consultasDeLimpieza(),
  ]
}

/**
 * En cada ingreso: si la persona había borrado su cuenta, sigue donde estaba. No solo al crearla: si esa vez falla, el próximo ingreso
 * lo repara. Sin marca no cambia nada. Nunca lanza: no puede impedir el ingreso.
 */
export async function recuperarConsumoAlVolver(userId: string, email: string): Promise<void> {
  try {
    await sql.transaction(consultasAlVolver(userId, marcaDeCuentaBorrada(email)))
  } catch (error) {
    // Sin la 087 (o la 026) no hay nada que recuperar.
    if (esFaltaDeMigracion(error)) return
    captureRouteFailure(error, { endpoint: 'lib/consumo-de-cuentas-borradas-server', operation: 'recuperarConsumoAlVolver' })
  }
}
