import { sql } from './db'
import { captureRouteFailure } from './observability'

/**
 * EQC6 · Un celular, dos alumnos: los pedidos de una tarea dicen de quién es la pantalla (`duenio`). `true` si no lo dicen
 * (un cliente o un borrador anterior), si es quien pide, o si es un invitado que pasó a ser quien pide
 * (`claimed_by_user_id`: la docente juntó dos invitados, o entró con Google). Valen dos cambios seguidos (se juntó con otro
 * invitado y ese entró con Google): el del medio tiene que ser invitado. Si no se puede saber, `false`.
 */
export async function esPantallaDeQuienPide(duenio: unknown, viewerId: string): Promise<boolean> {
  if (typeof duenio !== 'string' || duenio === viewerId) return true
  try {
    const filas = (await sql`
      SELECT 1 FROM users u
      LEFT JOIN users medio ON medio.id = u.claimed_by_user_id AND medio.is_guest = TRUE
      WHERE u.id = ${duenio} AND (u.claimed_by_user_id = ${viewerId} OR medio.claimed_by_user_id = ${viewerId})
      LIMIT 1
    `) as unknown[]
    return filas.length > 0
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/duenio-del-pedido-server', operation: 'esPantallaDeQuienPide' })
    return false
  }
}
