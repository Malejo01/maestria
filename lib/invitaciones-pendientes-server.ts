import { sql } from '@/lib/db'
import { normalizarNombre } from '@/lib/alumnos-docente'

/** CC5 · Módulo hoja: las invitaciones de un grupo que todavía no tienen alumno. `invitacion-al-entrar-server` las vuelve a exportar. */

export interface InvitacionPendiente {
  id: number
  nombre: string
}

type Fila = Record<string, unknown>

/**
 * Las invitaciones del grupo que todavía no tienen alumno: las que no se
 * funden con un miembro activo del mismo nombre.
 */
export async function pendientesDelGrupo(classroomId: number): Promise<InvitacionPendiente[]> {
  const [invitaciones, miembros] = await Promise.all([
    sql`SELECT id, nombre FROM classroom_invitations WHERE classroom_id = ${classroomId} ORDER BY nombre ASC, id ASC` as Promise<Fila[]>,
    sql`
      SELECT display_name FROM classroom_members
      WHERE classroom_id = ${classroomId} AND status = 'active'
    ` as Promise<Fila[]>,
  ])
  const ocupados = new Set(miembros.map((m) => normalizarNombre(String(m.display_name ?? ''))))
  return invitaciones
    .map((i) => ({ id: Number(i.id), nombre: String(i.nombre) }))
    .filter((i) => !ocupados.has(normalizarNombre(i.nombre)))
}
