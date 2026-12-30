import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'

/** L66 · Si ese invitado ya practicó algo (un cuestionario o una práctica propia). Es un aviso: si la lectura falla, no. */
export async function invitadoYaPractico(guestId: string): Promise<boolean> {
  try {
    const filas = (await sql`
      SELECT EXISTS (SELECT 1 FROM quiz_attempts WHERE user_id = ${guestId})
        OR EXISTS (SELECT 1 FROM autodidacta_resultados WHERE user_id = ${guestId}) AS hay
    `) as { hay: boolean }[]
    return filas[0]?.hay === true
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'portal-del-curso', operation: 'practica-de-invitado' })
    return false
  }
}
