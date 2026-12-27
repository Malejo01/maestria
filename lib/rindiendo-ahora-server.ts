import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { MINUTOS_SIN_LATIDO } from '@/lib/en-vivo'
import { tieneLa060 } from '@/lib/en-vivo-server'
import { resumirRindiendo, type LatidoReciente, type RindiendoAhora } from '@/lib/rindiendo-ahora'

/**
 * LS5 · Alumnos rindiendo ahora en cualquier grupo abierto del docente, con el
 * mismo criterio que AO7: latido de los últimos MINUTOS_SIN_LATIDO en el intento en curso
 * (intentos guardados + 1). Sin la 060 o si algo falla: null, «Hoy» queda como antes.
 */
export async function leerRindiendoAhora(teacherId: string): Promise<RindiendoAhora | null> {
  try {
    if (!(await tieneLa060())) return null
    const filas = (await sql`
      SELECT p.user_id, a.classroom_id, p.assignment_id, MAX(p.actualizada_el) AS ultima
      FROM progreso_en_vivo p
      JOIN classroom_assignments a ON a.id = p.assignment_id
      JOIN classrooms c ON c.id = a.classroom_id
      WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
        AND COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) = false
        AND p.user_id <> ${teacherId}
        AND EXISTS (SELECT 1 FROM classroom_members m WHERE m.classroom_id = a.classroom_id AND m.user_id = p.user_id AND m.status = 'active')
        AND p.actualizada_el >= NOW() - make_interval(mins => ${MINUTOS_SIN_LATIDO})
        AND p.intento_clave = (SELECT COUNT(*) + 1 FROM quiz_attempts qa WHERE qa.user_id = p.user_id AND qa.assignment_id = p.assignment_id)
      GROUP BY p.user_id, a.classroom_id, p.assignment_id
    `) as { user_id: string; classroom_id: number; assignment_id: number; ultima: unknown }[]
    const latidos: LatidoReciente[] = filas.map((f) => ({
      classroomId: Number(f.classroom_id),
      assignmentId: Number(f.assignment_id),
      userId: f.user_id,
      ultimaActividad: f.ultima instanceof Date ? f.ultima.toISOString() : new Date(String(f.ultima)).toISOString(),
    }))
    return resumirRindiendo(latidos, Date.now())
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/rindiendo-ahora-server', operation: 'leer' })
    return null
  }
}
