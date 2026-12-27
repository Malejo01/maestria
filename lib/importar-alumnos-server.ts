import { sql } from '@/lib/db'
import { candadoDelCurso } from '@/lib/preparacion-server'

type Fila = Record<string, unknown>

/**
 * AP1 · Lo que la importación necesita de la base. Todo se filtra por el
 * docente: un grupo que no es suyo (o cerrado) devuelve null.
 */

/** El grupo y los nombres que ya están (alumnos activos e invitaciones). null si no es del docente. */
export async function leerGrupoParaImportar(
  teacherId: string,
  grupoId: number,
): Promise<{ id: number; nombre: string; existentes: string[] } | null> {
  const grupos = (await sql`
    SELECT id, name FROM classrooms c
    WHERE id = ${grupoId} AND teacher_id = ${teacherId} AND status = 'open'
      AND COALESCE((to_jsonb(c)->>'ejemplo')::boolean, false) = false
  `) as Fila[]
  if (grupos.length === 0) return null
  const [miembros, invitaciones] = await Promise.all([
    sql`SELECT display_name FROM classroom_members WHERE classroom_id = ${grupoId} AND status = 'active' AND user_id <> ${teacherId}`,
    sql`SELECT nombre FROM classroom_invitations WHERE classroom_id = ${grupoId}`,
  ])
  return {
    id: Number(grupos[0].id),
    nombre: String(grupos[0].name),
    existentes: [
      ...(miembros as Fila[]).map((f) => String(f.display_name ?? '')),
      ...(invitaciones as Fila[]).map((f) => String(f.nombre ?? '')),
    ].filter(Boolean),
  }
}

/** Crea todas las invitaciones en una sola sentencia: o entran todas o ninguna. Devuelve los ids, en el orden de los nombres. */
export async function crearInvitaciones(grupoId: number, nombres: string[]): Promise<number[]> {
  if (nombres.length === 0) return []
  // EQD5.1: con el mismo candado que «Agregar alumno», así el que suma a mano ve lo importado.
  const [, filas] = (await sql.transaction([
    candadoDelCurso(grupoId),
    sql`
      INSERT INTO classroom_invitations (classroom_id, nombre)
      SELECT ${grupoId}, n FROM UNNEST(${nombres}::text[]) AS n
      RETURNING id
    `,
  ])) as [unknown, Fila[]]
  return filas.map((f) => Number(f.id)).sort((a, b) => a - b)
}

/** Borra invitaciones recién creadas (para deshacer el exceso de una carrera por el cupo). */
export async function borrarInvitaciones(grupoId: number, ids: number[]): Promise<void> {
  if (ids.length === 0) return
  await sql`DELETE FROM classroom_invitations WHERE id = ANY(${ids}::int[]) AND classroom_id = ${grupoId}`
}
