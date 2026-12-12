import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * LS328b · Al quitar a un alumno, sus links del informe para la familia (`informes_compartidos`, migración 047) de
 * esa docente se revocan, siempre que ya no le quede ninguna membresía activa con ella (en cualquier grupo, abierto o
 * cerrado). Sin esto, «Volver a sumar» (o entrar otra vez con el código) resucitaba el link viejo, y la docente no
 * tenía dónde revocarlo: la ficha de un alumno quitado no abre.
 *
 * Una sola sentencia: la membresía se mira en la misma consulta que revoca. Nunca lanza: si falla, avisa a Sentry y
 * el quitar sigue (el link ya no muestra nada mientras el alumno está quitado). Sin la 047 no hace nada.
 * Devuelve cuántos links revocó.
 */
export async function revocarInformesDelQuitado(teacherId: string, userId: string): Promise<number> {
  try {
    const filas = (await sql`
      UPDATE informes_compartidos i
      SET revocado_el = NOW()
      WHERE i.teacher_id = ${teacherId} AND i.alumno_id = ${userId} AND i.revocado_el IS NULL
        AND NOT EXISTS (
          SELECT 1 FROM classroom_members m
          JOIN classrooms c ON c.id = m.classroom_id
          WHERE c.teacher_id = ${teacherId} AND m.user_id = ${userId} AND m.status = 'active'
        )
      RETURNING i.id
    `) as unknown[]
    return Array.isArray(filas) ? filas.length : 0
  } catch (error) {
    // Sin la 047 no hay tabla (42P01): no hay nada que revocar.
    if (esFaltaDeMigracion(error)) return 0
    captureRouteFailure(error, { endpoint: 'lib/informe-revocar-server', operation: 'revocarInformesDelQuitado' })
    return 0
  }
}
