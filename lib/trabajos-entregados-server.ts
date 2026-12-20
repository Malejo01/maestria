import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { faltaLaTabla } from '@/lib/valvula-de-migracion'

/**
 * CQ3 (D5) · Qué trabajos prácticos de «Me preparo solo» ya se entregaron (migración 078, `trabajos_entregados`).
 *
 * La firma del trabajo vale 7 días y corrige UNA vez: al entregar se reserva su `emitidoEn` y una segunda entrega da 409 antes de llamar a la IA.
 * La reserva es un solo INSERT ... ON CONFLICT DO NOTHING sobre la clave primaria (persona, materia, hora de la firma): no se lee y después se
 * escribe, así que dos entregas en paralelo de la misma firma reservan una sola.
 *
 * LA VÁLVULA: sin la 078 (42P01) la reserva dice `sin_tabla` y la ruta baja la vigencia a 24 h sin revocar, que es lo de antes.
 * Cualquier otro error de la base se propaga: la ruta responde 500 sin gastar IA.
 */
export type ReservaDeEntrega = 'reservada' | 'ya_entregado' | 'sin_tabla'

export async function reservarEntrega(userId: string, programId: number, emitidoEn: number): Promise<ReservaDeEntrega> {
  try {
    const filas = (await sql`
      INSERT INTO trabajos_entregados (user_id, program_id, emitido_en)
      VALUES (${userId}, ${programId}, ${emitidoEn})
      ON CONFLICT DO NOTHING
      RETURNING 1
    `) as unknown[]
    return Array.isArray(filas) && filas.length > 0 ? 'reservada' : 'ya_entregado'
  } catch (error) {
    if (faltaLaTabla(error)) return 'sin_tabla'
    throw error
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
