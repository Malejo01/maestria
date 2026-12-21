import { cache } from 'react'
import { sql } from '@/lib/db'
import type { InvitacionCruda, MiembroCrudo } from '@/lib/alumnos-docente'

/**
 * CC5 · Módulo hoja: las dos lecturas de miembros e invitaciones de los grupos del docente. Salieron de `alumnos-docente-server`
 * para que `fichas-server` no lo importe (y él a `fichas-server`). `alumnos-docente-server` las vuelve a exportar.
 */

type Fila = Record<string, unknown>

/** BD4: con `cache`, una carga de la ficha que lo pide varias veces lo lee una sola vez. `grupoId` (AT3) acota la lectura a un solo grupo, en SQL; `userId` (LS315) a un solo alumno, con la misma comprobación de dueño. */
export const leerMiembros = cache(async function leerMiembros(teacherId: string, grupoId: number | null = null, userId: string | null = null): Promise<MiembroCrudo[]> {
  const filas = (await sql`
    SELECT m.user_id, m.display_name, m.contexto, m.joined_at,
           c.id AS grupo_id, c.name AS grupo_nombre,
           p.id AS materia_id, p.subject_name,
           u.is_guest,
           COALESCE((to_jsonb(c) ->> 'ejemplo')::boolean, false) AS ejemplo
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    JOIN users u ON u.id = m.user_id
    WHERE c.teacher_id = ${teacherId}
      AND c.status = 'open'
      AND m.status = 'active'
      AND m.user_id <> ${teacherId}
      AND (${grupoId}::int IS NULL OR c.id = ${grupoId})
      AND (${userId}::text IS NULL OR m.user_id = ${userId})
    ORDER BY m.joined_at ASC, m.id ASC
  `) as Fila[]

  return filas.map((fila) => ({
    userId: String(fila.user_id),
    nombre: String(fila.display_name),
    contexto: fila.contexto === null ? null : String(fila.contexto),
    grupoId: Number(fila.grupo_id),
    grupoNombre: String(fila.grupo_nombre),
    materia: String(fila.subject_name),
    materiaId: Number(fila.materia_id),
    esInvitadoSinCuenta: Boolean(fila.is_guest),
    seSumoEl: new Date(fila.joined_at as string).toISOString(),
    ejemplo: fila.ejemplo === true,
  }))
})

export async function leerInvitaciones(teacherId: string, grupoId: number | null = null): Promise<InvitacionCruda[]> {
  const filas = (await sql`
    SELECT i.id, i.nombre, i.contexto, i.created_at,
           c.id AS grupo_id, c.name AS grupo_nombre, c.join_code,
           p.id AS materia_id, p.subject_name
    FROM classroom_invitations i
    JOIN classrooms c ON c.id = i.classroom_id
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE c.teacher_id = ${teacherId} AND c.status = 'open'
      AND (${grupoId}::int IS NULL OR c.id = ${grupoId})
    ORDER BY i.created_at ASC, i.id ASC
  `) as Fila[]

  return filas.map((fila) => ({
    id: Number(fila.id),
    nombre: String(fila.nombre),
    contexto: fila.contexto === null ? null : String(fila.contexto),
    grupoId: Number(fila.grupo_id),
    grupoNombre: String(fila.grupo_nombre),
    materia: String(fila.subject_name),
    materiaId: Number(fila.materia_id),
    codigo: String(fila.join_code),
    creadaEl: new Date(fila.created_at as string).toISOString(),
  }))
}
