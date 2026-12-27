/**
 * AK1: lo que los temas abiertos a la práctica necesitan de la base.
 *
 * LA VÁLVULA: sin la 056 (columna `classrooms.practica_temas`) el temario de la
 * práctica es el programa entero, la opción del docente no aparece
 * (`tieneLa056()` en falso) y nunca se nombra la columna. Nada rompe sin la migración.
 */
import { fueDiagnostico } from '@/lib/fue-diagnostico-sql'
import { sql } from '@/lib/db'
import { abiertosDeLaColumna, abiertosVivos, ejerciciosPorTema, validarTemasElegidos } from '@/lib/practica-temas'

type Fila = Record<string, unknown>

let confirmada = false

/** Si está la columna de la 056. Recuerda sólo el sí. */
export async function tieneLa056(): Promise<boolean> {
  if (confirmada) return true
  const filas = (await sql`
    SELECT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'classrooms' AND column_name = 'practica_temas') AS existe
  `) as Fila[]
  confirmada = filas[0]?.existe === true
  return confirmada
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa056(): void {
  confirmada = false
}

export interface TemasDeLaPracticaDelGrupo {
  /** Sin la 056 no hay opción. */
  disponible: boolean
  unidades: { id: string; name: string; topics: { id: string; name: string }[] }[]
  /** Ids abiertos; null = todo el temario. */
  abiertos: string[] | null
  /** AQ2 · Ejercicios de práctica de los últimos 7 días por id de tema. Sin dato, vacío. */
  ejercicios: Record<string, number>
}

const unidadesDe = (valor: unknown): TemasDeLaPracticaDelGrupo['unidades'] =>
  (Array.isArray(valor) ? valor : []).map((u: Fila, n) => ({
    id: typeof u?.id === 'string' && u.id ? u.id : `u${n + 1}`,
    name: typeof u?.name === 'string' ? u.name : `Unidad ${n + 1}`,
    topics: (Array.isArray(u?.topics) ? (u.topics as Fila[]) : [])
      .filter((t) => typeof t?.id === 'string' && t.id && typeof t?.name === 'string')
      .map((t) => ({ id: String(t.id), name: String(t.name) })),
  }))

/** AQ2 · La práctica (sin tarea) de los últimos 7 días por tema. Si la lectura falla, sin contadores: nada más cambia. */
async function ejerciciosDeLaSemana(classroomId: number, unidades: TemasDeLaPracticaDelGrupo['unidades']): Promise<Record<string, number>> {
  try {
    const filas = (await sql`
      SELECT qa.topic_name, COUNT(*)::int AS total
      FROM quiz_answers qa
      JOIN quiz_attempts att ON att.id = qa.quiz_attempt_id
      WHERE att.classroom_id = ${classroomId}
        AND att.assignment_id IS NULL AND NOT ${fueDiagnostico('att')}
        AND att.completed_at >= NOW() - INTERVAL '7 days'
      GROUP BY qa.topic_name
    `) as Fila[]
    return ejerciciosPorTema(unidades, filas)
  } catch {
    return {}
  }
}

/** El temario del grupo y lo que está abierto. El llamador ya verificó que el grupo es del docente. */
export async function temasDeLaPracticaDelGrupo(classroomId: number): Promise<TemasDeLaPracticaDelGrupo | null> {
  const disponible = await tieneLa056()
  const filas = (await sql`
    SELECT p.units, to_jsonb(c) -> 'practica_temas' AS practica_temas
    FROM classrooms c
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE c.id = ${classroomId}
    LIMIT 1
  `) as Fila[]
  if (!filas[0]) return null
  const unidades = unidadesDe(filas[0].units)
  return {
    disponible,
    unidades,
    abiertos: disponible ? abiertosVivos(unidades, abiertosDeLaColumna(filas[0].practica_temas)) : null,
    ejercicios: disponible ? await ejerciciosDeLaSemana(classroomId, unidades) : {},
  }
}

export type ResultadoDeFijarTemas =
  | { ok: true; abiertos: string[] | null }
  | { ok: false; motivo: 'sin_migracion' | 'no_es_suyo' | 'formato' | 'vacio' | 'fuera_del_temario' }

/** Fija los temas abiertos de un grupo del docente, validados contra el programa del grupo. */
export async function fijarTemasAbiertos(classroomId: number, teacherId: string, elegidos: unknown): Promise<ResultadoDeFijarTemas> {
  if (!(await tieneLa056())) return { ok: false, motivo: 'sin_migracion' }
  const filas = (await sql`
    SELECT p.units
    FROM classrooms c
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE c.id = ${classroomId} AND c.teacher_id = ${teacherId}
    LIMIT 1
  `) as Fila[]
  if (!filas[0]) return { ok: false, motivo: 'no_es_suyo' }
  const valido = validarTemasElegidos(unidadesDe(filas[0].units), elegidos)
  if (!valido.ok) return { ok: false, motivo: valido.motivo }
  const json = valido.temas === null ? null : JSON.stringify(valido.temas)
  const actualizadas = (await sql`
    UPDATE classrooms SET practica_temas = ${json}::jsonb, updated_at = NOW()
    WHERE id = ${classroomId} AND teacher_id = ${teacherId}
    RETURNING id
  `) as Fila[]
  if (actualizadas.length === 0) return { ok: false, motivo: 'no_es_suyo' }
  return { ok: true, abiertos: valido.temas }
}

/**
 * Los temas que un alumno con cuenta puede practicar de un programa: la unión de
 * lo abierto en sus grupos abiertos con ese programa. null = sin límite (no es
 * miembro de ningún grupo con ese programa, o alguno de sus grupos abre todo).
 */
export async function temasAbiertosParaElAlumno(userId: string, programaId: number): Promise<string[] | null> {
  if (!(await tieneLa056())) return null
  const filas = (await sql`
    SELECT to_jsonb(c) -> 'practica_temas' AS practica_temas, p.units
    FROM classroom_members m
    JOIN classrooms c ON c.id = m.classroom_id
    JOIN teacher_programs p ON p.id = c.teacher_program_id
    WHERE m.user_id = ${userId} AND m.status = 'active' AND c.status = 'open' AND c.teacher_program_id = ${programaId}
  `) as Fila[]
  if (filas.length === 0) return null
  const unidos = new Set<string>()
  for (const fila of filas) {
    const abiertos = abiertosVivos(unidadesDe(fila.units), abiertosDeLaColumna(fila.practica_temas))
    if (!abiertos) return null
    abiertos.forEach((id) => unidos.add(id))
  }
  return [...unidos]
}
