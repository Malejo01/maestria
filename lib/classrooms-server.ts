import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { generateJoinCode, MAXIMO_DE_INTENTOS } from '@/lib/classrooms'
import { cantidadDeDestinatarios, destinatarioDeFila } from '@/lib/destinatario'
import { conDestinatarios } from '@/lib/destinatarios-server'

/**
 * Join codes are short by design, so collisions are rare but not impossible.
 * Rather than catch the unique-violation at INSERT time (which would waste the
 * surrounding transaction), probe first and retry a handful of times.
 */
export async function createUniqueJoinCode(maxAttempts = 8): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = generateJoinCode()
    const rows = await sql`SELECT 1 FROM classrooms WHERE join_code = ${code} LIMIT 1`
    if (rows.length === 0) return code
  }

  throw new Error('No se pudo generar un código de aula único')
}

export interface OwnedClassroomRow {
  id: number
  teacher_id: string
  teacher_program_id: number
  name: string
  join_code: string
  status: 'open' | 'closed'
  created_at: string
  subject_name: string
  nivel: string | null
  grado: string | null
  icon_name: string
  color_name: string
}

/**
 * Loads an aula only if it belongs to this teacher. Every teacher route calls
 * this before touching anything, so ownership is enforced in one place instead
 * of being re-derived (and eventually forgotten) per handler.
 */
export async function getOwnedClassroom(
  classroomId: number,
  teacherId: string
): Promise<OwnedClassroomRow | null> {
  const rows = (await sql`
    SELECT c.id, c.teacher_id, c.teacher_program_id, c.name, c.join_code, c.status, c.created_at,
           p.subject_name, p.nivel, p.grado, p.icon_name, p.color_name
    FROM classrooms c
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE c.id = ${classroomId} AND c.teacher_id = ${teacherId}
    LIMIT 1
  `) as OwnedClassroomRow[]

  return rows[0] ?? null
}

/** Active roster plus the aggregate the teacher's table shows per student. */
export async function getClassroomMembers(classroomId: number) {
  return (await sql`
    SELECT m.id,
           m.user_id,
           m.display_name,
           m.is_verified,
           m.joined_at,
           COUNT(a.id)::int   AS attempt_count,
           -- AK3: la nota es sólo de las tareas (sin práctica ni diagnósticos).
           AVG(a.score) FILTER (WHERE a.total_questions > COALESCE(a.ungraded_answers, 0) AND a.assignment_id IS NOT NULL AND NOT EXISTS (
             SELECT 1 FROM classroom_assignments da JOIN teacher_quizzes dq ON dq.id = da.teacher_quiz_id
             WHERE da.id = a.assignment_id AND ${esDiagnostico('a', 'dq')})) AS average_score,
           MAX(a.completed_at) AS last_attempt_at
    FROM classroom_members m
    LEFT JOIN quiz_attempts a
      ON a.user_id = m.user_id AND a.classroom_id = m.classroom_id
    WHERE m.classroom_id = ${classroomId} AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id)
    GROUP BY m.id, m.user_id, m.display_name, m.is_verified, m.joined_at
    ORDER BY m.display_name
  `) as FilaSql[]
}

/**
 * Las asignaciones de un grupo, para el docente: todas, también las que son
 * sólo para un alumno (L0), que vienen marcadas con su destinatario.
 */
/** AQ5 · Una fila de las consultas de aulas: columnas que cambian por consulta; se leen con Number()/String(). */
export type FilaSql = Record<string, unknown>

export async function getClassroomAssignments(classroomId: number) {
  const filas = (await consultarAsignaciones(classroomId)) as FilaSql[]
  // AD3a: las tareas para varios traen su lista y entre cuántos se reparten
  // (`destinatarios_total`). Sin la 052 no cambia nada.
  const conLista = await conDestinatarios(filas)
  if (!conLista.some((f) => Array.isArray(f.destinatarios))) return conLista
  const activos = ((await sql`
    SELECT m.user_id FROM classroom_members m WHERE m.classroom_id = ${classroomId} AND m.status = 'active' AND m.user_id <> (SELECT teacher_id FROM classrooms WHERE id = m.classroom_id)
  `) as FilaSql[]).map((m) => String(m.user_id))
  return conLista.map((f) =>
    Array.isArray(f.destinatarios)
      ? { ...f, destinatarios_total: cantidadDeDestinatarios(destinatarioDeFila(f), activos) }
      : f,
  )
}

async function consultarAsignaciones(classroomId: number) {
  return (await sql`
    SELECT a.id,
           a.teacher_quiz_id,
           a.opens_at,
           a.due_at,
           a.max_attempts,
           a.created_at,
           q.title,
           q.mode,
           q.question_count,
           to_jsonb(a) ->> 'solo_user_id'       AS solo_user_id,
           to_jsonb(a) ->> 'solo_invitacion_id' AS solo_invitacion_id,
           COUNT(DISTINCT att.user_id)::int AS students_started,
           COUNT(att.id)::int              AS attempt_count
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    LEFT JOIN quiz_attempts att ON att.assignment_id = a.id
    WHERE a.classroom_id = ${classroomId}
    GROUP BY a.id, q.title, q.mode, q.question_count
    ORDER BY a.created_at DESC
  `) as FilaSql[]
}

/**
 * Parses a client-supplied ISO timestamp. Returns undefined when the field was
 * absent (leave as-is) and null when it was explicitly cleared.
 */
export function parseOptionalDate(value: unknown): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  // LS272: solo un texto ISO 8601 (`2026-12-15`, `2026-12-15T23:59:00-03:00`, lo que da `toISOString()`). `new Date(String(x))` aceptaba
  // un número («5» → mayo de 2001), un día que no existe (2026-02-31 → 3 de marzo) y años de cualquier siglo.
  if (typeof value !== 'string') return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/.exec(value)
  if (!m) return undefined
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (anio < 2000 || anio > 2100) return undefined
  const calendario = new Date(Date.UTC(anio, mes - 1, dia))
  if (calendario.getUTCFullYear() !== anio || calendario.getUTCMonth() !== mes - 1 || calendario.getUTCDate() !== dia) return undefined
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] ?? 0) > 59)) return undefined

  // LS476: con hora y sin zona, `new Date` la lee en la zona del servidor (UTC en Vercel: 23:30 pasaría a ser 20:30 de Argentina). Es hora de Argentina.
  const sinZona = m[4] !== undefined && !/(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  const parsed = new Date(sinZona ? `${value}-03:00` : value)
  return Number.isNaN(parsed.getTime()) ? undefined : parsed
}

export function parseOptionalPositiveInt(value: unknown): number | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === '') return null
  // LS272: un número o un texto de solo dígitos. `Number(x)` aceptaba `true` (1), `[3]` (3), `'1e3'` y `' 5 '`.
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d{1,4}$/.test(value))) return undefined

  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 && parsed <= MAXIMO_DE_INTENTOS ? parsed : undefined
}
