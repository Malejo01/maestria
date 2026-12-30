import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { conEntregasPorCurso } from '@/lib/entregas-por-curso-server'
import { leerMandadas } from '@/lib/mandadas-server'
import { contarMarcadas } from '@/lib/corregir-tipos'

/** L69-5: en la lista liviana, a cuántas tareas (las más nuevas) se les cuentan las preguntas de tipo que no encaja. */
export const TAREAS_CON_MARCADAS = 20

/**
 * Forma del SELECT sobre `teacher_quizzes` — ver
 * scripts/003-teacher-quizzes-and-program-style.sql.
 *
 * `selected_topics` y `questions` son JSONB y quedan `unknown`: se reenvían tal cual al
 * cliente sin leerlos, así que afirmar una forma acá sería inventar un contrato que nadie
 * verifica. `mode` y `status` sí llevan su unión porque el CHECK de la tabla la garantiza.
 */
export interface TeacherQuizRow {
  id: number
  user_id: string
  teacher_program_id: number
  title: string
  subject_name: string
  mode: 'teorico' | 'practico' | 'mixto'
  status: 'saved' | 'pending_share'
  selected_topics: unknown
  question_count: number
  questions: unknown
  pedagogy_context: string | null
  created_at: Date | null
  updated_at: Date | null
  /** L1: 'tarea' | 'diagnostico' (027), leído con to_jsonb: NULL sin la migración. */
  tipo: string | null
  /** AM5: 'true' si es un borrador (058), leído con to_jsonb: NULL sin la migración. */
  borrador: string | null
}

/** Los filtros ya leídos y validados de la lista (los valida quien llama: la ruta responde 400, la página usa los de siempre). */
export interface FiltrosDeTareas {
  /** `?programId=` ya validado, o null. */
  programa?: number | null
  /** `?subject=`, tal cual llegó (se recorta y baja a minúsculas acá). */
  subject?: string | null
  /** `?mode=`: vacío o null no filtra. */
  mode?: string | null
  /** `?createdAfter=`: una fecha inválida no filtra. */
  createdAfter?: string | null
  /** `?resumen=1`: la lista sin `questions` ni «mandadas». */
  resumen?: boolean
  /**
   * L69-5 · `?resumen=1&mandadas=1`, la lista del panel: sin `questions`, con «mandadas» y con `marcadas` en las
   * `TAREAS_CON_MARCADAS` más nuevas. De la base salen solo las preguntas de esas, sin la explicación.
   */
  conMandadas?: boolean
}

export type TareaDelDocenteRow = TeacherQuizRow | Omit<TeacherQuizRow, 'questions'> | (TeacherQuizRow & { mandadas: unknown[] })

/**
 * EQB9.1 · La lista de tareas guardadas de una docente, compartida por `GET /api/teacher/quizzes` y por la página
 * `/teacher?seccion=tareas` (que la lee en el servidor). Devuelve exactamente lo que la ruta responde en `quizzes`.
 * Lanza si la consulta principal falla; si falla «Mandada a…» la lista sale sin esa línea.
 */
export async function leerTareasDelDocente(userId: string, filtros: FiltrosDeTareas = {}): Promise<TareaDelDocenteRow[]> {
  const subjectFilter = filtros.subject?.trim().toLowerCase() || ''
  const modeFilter = filtros.mode
  const createdAfter = filtros.createdAfter

  // LS379: el modo y la fecha se filtran en la base (antes se traía toda la lista, con las preguntas de cada tarea, y se
  // filtraba acá). Mismo criterio que tenía el filtro de JavaScript: un modo vacío no filtra; una fecha inválida no
  // filtra; una fila sin fecha cuenta como la época. La materia por texto sigue en JavaScript: el `lower()` de la base
  // y `toLowerCase()` no coinciden en todas las letras, y un cambio ahí haría desaparecer tareas.
  const modo = modeFilter && modeFilter.length > 0 ? modeFilter : null
  const createdAfterTime = createdAfter ? new Date(createdAfter).getTime() : Number.NaN
  // LS379b: se acota a [época, 9999-12-31] para que Postgres siempre pueda leerla (un año de 5 cifras o negativo
  // daba 500). No cambia el resultado: toda fila cuenta desde la época, y después del 9999 no hay ninguna.
  const desde = Number.isNaN(createdAfterTime)
    ? null
    : new Date(Math.min(Math.max(createdAfterTime, 0), Date.UTC(9999, 11, 31, 23, 59, 59))).toISOString()
  const programa = filtros.programa ?? null
  // LS383: `?resumen=1` es la misma lista sin `questions` (la base ni las lee): para quien solo muestra título y cantidad.
  const resumen = filtros.resumen === true
  const conMandadas = filtros.conMandadas === true

  const rows = (await sql`
    SELECT id, user_id, teacher_program_id, title, subject_name, mode, status, selected_topics, question_count,
           CASE
             WHEN NOT ${resumen}::boolean THEN questions
             WHEN ${conMandadas}::boolean AND row_number() OVER (ORDER BY created_at DESC) <= ${TAREAS_CON_MARCADAS}::int THEN (
               SELECT jsonb_agg(CASE WHEN jsonb_typeof(p) = 'object' THEN p - 'explanation' ELSE p END)
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) AS t(p)
             )
           END AS questions,
           pedagogy_context, created_at, updated_at,
           to_jsonb(q) ->> 'tipo' AS tipo,
           to_jsonb(q) ->> 'borrador' AS borrador
    FROM teacher_quizzes q
    WHERE user_id = ${userId}
      AND (${programa}::int IS NULL OR teacher_program_id = ${programa}::int)
      AND (${modo}::text IS NULL OR mode = ${modo}::text)
      AND (${desde}::timestamptz IS NULL OR COALESCE(created_at, 'epoch'::timestamptz) >= ${desde}::timestamptz)
    ORDER BY created_at DESC
  `) as TeacherQuizRow[]

  const filteredRows = rows
    .filter((quiz) => subjectFilter.length === 0 || (quiz.subject_name || '').toLowerCase().includes(subjectFilter))
    .map((quiz) => {
      if (!resumen) return quiz
      const { questions, ...sinPreguntas } = quiz
      return conMandadas && Array.isArray(questions) ? { ...sinPreguntas, marcadas: contarMarcadas(questions) } : sinPreguntas
    })

  // CG6 · «Mandada a…»: UNA consulta agrupada con las asignaciones de esta docente (sus grupos y sus tareas), no una por tarea.
  // Fuera de `?resumen=1`. Si falla, la lista sale como siempre (sin la línea).
  if ((resumen && !conMandadas) || filteredRows.length === 0) return filteredRows
  let mandadas = await leerMandadas(userId).catch((error) => {
    captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'GET mandadas' })
    return null
  })
  // EQD7.2 · Las que fueron a varios cursos llevan cuántos entregaron en cada uno. Si falla, quedan los enlaces solos.
  if (mandadas) {
    mandadas = await conEntregasPorCurso(userId, mandadas).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/teacher/quizzes', operation: 'GET entregas por curso' })
      return mandadas
    })
  }
  return mandadas
    ? filteredRows.map((quiz) => ({ ...(quiz as TeacherQuizRow), mandadas: mandadas.get(Number(quiz.id)) ?? [] }))
    : filteredRows
}
