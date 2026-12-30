/**
 * BD4 · A dónde se le puede mandar una tarea a un alumno (o invitación) y qué tareas
 * guardadas hay. Antes lo leía el navegador después de dibujar la ficha («Mandarle una
 * tarea» aparecía tarde y corría a los otros botones); ahora lo comparten la ruta y la
 * página de la ficha en el servidor.
 */

import { sql } from '@/lib/db'
import { tieneLa052 } from '@/lib/destinatarios-server'
import { bloqueoIndividual, bloqueoParaMandar } from '@/lib/planes-server'

type Fila = Record<string, unknown>

export interface GrupoParaMandar {
  classroomId: number
  nombre: string
  materiaId: number
  materia: string
}

export interface GruposParaMandar {
  /** Falso sin la 052. */
  disponible: boolean
  /** Falso en el plan Aula. */
  permitido: boolean
  /** L59 (K11): el plan venció: no se manda. */
  vencido?: boolean
  grupos: GrupoParaMandar[]
}

export type DestinoParaMandar = { userId: string } | { invitacionId: number }

export async function leerGruposParaMandar(teacher: { id: string; email: string | null }, destino: DestinoParaMandar): Promise<GruposParaMandar> {
  if (!(await tieneLa052())) return { disponible: false, permitido: false, grupos: [] }

  const filas = (
    'userId' in destino
      ? await sql`
          SELECT c.id AS grupo_id, c.name AS grupo, p.id AS materia_id, p.subject_name AS materia
          FROM classroom_members m
          JOIN classrooms c ON c.id = m.classroom_id
          JOIN teacher_programs p ON p.id = c.teacher_program_id
          WHERE c.teacher_id = ${teacher.id} AND c.status = 'open'
            AND m.user_id = ${destino.userId} AND m.status = 'active'
          ORDER BY p.subject_name ASC, c.id ASC
        `
      : await sql`
          SELECT c.id AS grupo_id, c.name AS grupo, p.id AS materia_id, p.subject_name AS materia
          FROM classroom_invitations i
          JOIN classrooms c ON c.id = i.classroom_id
          JOIN teacher_programs p ON p.id = c.teacher_program_id
          WHERE c.teacher_id = ${teacher.id} AND c.status = 'open' AND i.id = ${destino.invitacionId}
          ORDER BY p.subject_name ASC, c.id ASC
        `
  ) as Fila[]

  const bloqueo = await bloqueoIndividual(teacher.id, teacher.email, {
    alumnoId: 'userId' in destino ? destino.userId : null,
    invitacionId: 'invitacionId' in destino ? destino.invitacionId : null,
  })
  // L59 (K11): vencido no manda; la pantalla lo dice en lugar de ofrecerlo.
  const vencido = (await bloqueoParaMandar(teacher.id, teacher.email, { alumnoId: 'userId' in destino ? destino.userId : null, invitacionId: 'invitacionId' in destino ? destino.invitacionId : null })) !== null
  return {
    disponible: true,
    permitido: bloqueo === null && !vencido,
    ...(vencido ? { vencido: true } : {}),
    grupos: filas.map((f) => ({
      classroomId: Number(f.grupo_id),
      nombre: String(f.grupo),
      materiaId: Number(f.materia_id),
      materia: String(f.materia),
    })),
  }
}

export interface TareaParaMandar {
  id: number
  title: string
  teacher_program_id: number
  question_count: number
  status: string | null
  tipo: string | null
  borrador: string | null
}

/** Las tareas guardadas del docente, con lo justo para elegir cuál mandar (sin las preguntas). */
export async function leerTareasParaMandar(teacherId: string): Promise<TareaParaMandar[]> {
  const filas = (await sql`
    SELECT id, teacher_program_id, title, status, question_count,
           to_jsonb(q) ->> 'tipo' AS tipo,
           to_jsonb(q) ->> 'borrador' AS borrador
    FROM teacher_quizzes q
    WHERE user_id = ${teacherId}
    ORDER BY created_at DESC
  `) as Fila[]
  return filas.map((f) => ({
    id: Number(f.id),
    title: String(f.title),
    teacher_program_id: Number(f.teacher_program_id),
    question_count: Number(f.question_count),
    status: f.status === null || f.status === undefined ? null : String(f.status),
    tipo: f.tipo === null || f.tipo === undefined ? null : String(f.tipo),
    borrador: f.borrador === null || f.borrador === undefined ? null : String(f.borrador),
  }))
}
