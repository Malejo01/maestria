import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion, faltaLaTabla } from '@/lib/valvula-de-migracion'

/**
 * CQ3 (D5) · Qué trabajos prácticos de «Me preparo solo» ya se entregaron (migración 078, `trabajos_entregados`).
 *
 * La firma del trabajo vale 7 días y corrige UNA vez: al entregar se reserva su `emitidoEn` y una segunda entrega da 409 antes de llamar a la IA.
 * La reserva es un solo INSERT ... ON CONFLICT DO UPDATE ... WHERE sobre la clave primaria (persona, materia, hora de la firma): no se lee y después
 * se escribe, así que dos entregas en paralelo de la misma firma reservan una sola.
 *
 * «Reservada» no es «corregida»: la fila lleva `corregido_el`, que se marca cuando la IA devolvió las correcciones. Si la función muere a mitad de
 * la IA (el `finally` no corre), la fila queda reservada y sin corregir: pasados 3 minutos (maxDuration 120 s más margen) se puede retomar.
 * Antes de los 3 minutos da `corrigiendo` (409 que no borra el borrador); corregida, `ya_entregado`.
 *
 * LA VÁLVULA: sin la 078 (42P01) la reserva dice `sin_tabla` y la ruta baja la vigencia a 24 h sin revocar, que es lo de antes.
 * Con la tabla pero sin la columna `corregido_el` (42703) se degrada a la reserva simple (ON CONFLICT DO NOTHING): una fila existente es `ya_entregado`.
 * Cualquier otro error de la base se propaga: la ruta responde 500 sin gastar IA.
 */
export type ReservaDeEntrega = 'reservada' | 'ya_entregado' | 'corrigiendo' | 'sin_tabla'

/** Cuánto se espera a una corrección en curso antes de retomar su fila: maxDuration de la ruta (120 s) más margen. */
export const RETOMAR_TRAS_MINUTOS = 3

async function reservaSimple(userId: string, programId: number, emitidoEn: number): Promise<ReservaDeEntrega> {
  const filas = (await sql`
    INSERT INTO trabajos_entregados (user_id, program_id, emitido_en)
    VALUES (${userId}, ${programId}, ${emitidoEn})
    ON CONFLICT DO NOTHING
    RETURNING 1
  `) as unknown[]
  return Array.isArray(filas) && filas.length > 0 ? 'reservada' : 'ya_entregado'
}

export async function reservarEntrega(userId: string, programId: number, emitidoEn: number): Promise<ReservaDeEntrega> {
  try {
    const filas = (await sql`
      INSERT INTO trabajos_entregados (user_id, program_id, emitido_en)
      VALUES (${userId}, ${programId}, ${emitidoEn})
      ON CONFLICT (user_id, program_id, emitido_en) DO UPDATE SET entregado_el = NOW()
      WHERE trabajos_entregados.corregido_el IS NULL AND trabajos_entregados.entregado_el < NOW() - make_interval(mins => ${RETOMAR_TRAS_MINUTOS})
      RETURNING 1
    `) as unknown[]
    if (Array.isArray(filas) && filas.length > 0) return 'reservada'
    // La fila existe y no se pudo retomar: ¿se está corrigiendo o ya se corrigió?
    const estado = (await sql`
      SELECT corregido_el FROM trabajos_entregados
      WHERE user_id = ${userId} AND program_id = ${programId} AND emitido_en = ${emitidoEn}
    `) as { corregido_el: unknown }[]
    // Si la fila se borró entre las dos sentencias (se liberó), no hay nada corrigiéndose: se trata como entregada y reintenta.
    return Array.isArray(estado) && estado.length > 0 && estado[0].corregido_el == null ? 'corrigiendo' : 'ya_entregado'
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_tabla'
    if (esFaltaDeMigracion(error)) {
      // La tabla está (42P01 ya salió arriba): falta solo la columna (42703).
      try {
        return await reservaSimple(userId, programId, emitidoEn)
      } catch (otro) {
        if (faltaLaTabla(otro)) return 'sin_tabla'
        throw otro
      }
    }
    throw error
  }
}

/** La IA devolvió las correcciones: la fila pasa a «corregida» (ya no se retoma). Nunca lanza; sin la columna (42703) o la tabla calla. */
export async function marcarCorregida(userId: string, programId: number, emitidoEn: number): Promise<void> {
  try {
    await sql`UPDATE trabajos_entregados SET corregido_el = NOW() WHERE user_id = ${userId} AND program_id = ${programId} AND emitido_en = ${emitidoEn}`
  } catch (error) {
    if (esFaltaDeMigracion(error)) return
    captureRouteFailure(error, { endpoint: 'lib/trabajos-entregados-server', operation: 'marcarCorregida' })
  }
}

/** La corrección no salió: la fila se borra para que reintente con lo que escribió. Nunca lanza (si falla, avisa y la firma queda gastada). */
export async function liberarEntrega(userId: string, programId: number, emitidoEn: number): Promise<void> {
  try {
    await sql`DELETE FROM trabajos_entregados WHERE user_id = ${userId} AND program_id = ${programId} AND emitido_en = ${emitidoEn}`
  } catch (error) {
    if (faltaLaTabla(error)) return
    captureRouteFailure(error, { endpoint: 'lib/trabajos-entregados-server', operation: 'liberarEntrega' })
  }
}
