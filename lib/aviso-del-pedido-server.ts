import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { elAvisoPuedeSalir } from '@/lib/pedido-de-materia-server'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * L57 (C685) · Para /admin/programas/[clave]: qué pasa con quien pidió la materia cuando se publique. Se pregunta si hay una fila de
 * aviso (y si sigue pendiente con email), sin leer el email. «Sin aviso» solo sin ninguna fila. `marcaConEmail`: un pedido de antes de la 083 tiene el email en la marca y no le sale mail solo.
 * null = no hay nada cierto para decir (aviso apagado, ya enviado u omitido, pedido viejo con email o falla la lectura). Nunca lanza.
 */
export async function avisoAlPublicar(programaId: number, marcaConEmail: boolean): Promise<'sin_aviso' | 'se_manda' | null> {
  try {
    let fila: { pendiente: boolean } | undefined
    try {
      const filas = (await sql`
        SELECT (estado = 'pendiente' AND email IS NOT NULL) AS pendiente FROM avisos_de_pedido
        WHERE programa_id = ${programaId}
        ORDER BY 1 DESC
        LIMIT 1
      `) as { pendiente: boolean }[]
      fila = filas[0]
    } catch (error) {
      if (!esFaltaDeMigracion(error)) throw error
    }
    if (fila) return fila.pendiente && (await elAvisoPuedeSalir()) ? 'se_manda' : null
    return marcaConEmail ? null : 'sin_aviso'
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/aviso-del-pedido-server', operation: 'avisoAlPublicar' })
    return null
  }
}
