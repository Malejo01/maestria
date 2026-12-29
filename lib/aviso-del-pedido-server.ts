import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { elAvisoPuedeSalir } from '@/lib/pedido-de-materia-server'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * L57 (C685) · Para /admin/programas/[clave]: qué pasa con quien pidió la materia cuando se publique. Se pregunta si hay un email
 * guardado, sin leerlo. `marcaConEmail`: un pedido de antes de la 083 tiene el email en la marca y no le sale mail solo.
 * null = no hay nada cierto para decir (aviso apagado, pedido viejo con email o falla la lectura). Nunca lanza.
 */
export async function avisoAlPublicar(programaId: number, marcaConEmail: boolean): Promise<'sin_aviso' | 'se_manda' | null> {
  try {
    let hay = false
    try {
      const filas = (await sql`
        SELECT 1 AS uno FROM avisos_de_pedido
        WHERE programa_id = ${programaId} AND estado = 'pendiente' AND email IS NOT NULL
        LIMIT 1
      `) as unknown[]
      hay = filas.length > 0
    } catch (error) {
      if (!esFaltaDeMigracion(error)) throw error
    }
    if (hay) return (await elAvisoPuedeSalir()) ? 'se_manda' : null
    return marcaConEmail ? null : 'sin_aviso'
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/aviso-del-pedido-server', operation: 'avisoAlPublicar' })
    return null
  }
}
