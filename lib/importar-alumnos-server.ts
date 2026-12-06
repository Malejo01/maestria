import { sql } from '@/lib/db'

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
    SELECT id, name FROM classrooms
    WHERE id = ${grupoId} AND teacher_id = ${teacherId} AND status = 'open'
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

/** Crea todas las invitaciones en una sola sentencia: o entran todas o ninguna. */
export async function crearInvitaciones(grupoId: number, nombres: string[]): Promise<number> {
  if (nombres.length === 0) return 0
  const filas = (await sql`
    INSERT INTO classroom_invitations (classroom_id, nombre)
    SELECT ${grupoId}, n FROM UNNEST(${nombres}::text[]) AS n
    RETURNING id
  `) as Fila[]
  return filas.length
}
