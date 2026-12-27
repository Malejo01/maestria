import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'

/**
 * EQD1.4 · ¿Está la columna de la 084? Solo se recuerda el «sí»: así, cuando Mauro la corra, la app empieza a marcar sin redeploy.
 * Si no se puede averiguar, «no»: un guardado de intento nunca falla por esto (el relleno de la migración se puede volver a correr).
 */
let confirmada = false

export async function tieneLa084(): Promise<boolean> {
  if (confirmada) return true
  try {
    const filas = (await sql`
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'quiz_attempts' AND column_name = 'fue_diagnostico'
      LIMIT 1
    `) as unknown[]
    confirmada = filas.length > 0
    return confirmada
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/fue-diagnostico-server', operation: 'tieneLa084' })
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa084() {
  confirmada = false
}
