/**
 * L11-1 · Lo que la persona ya respondió en tareas, para que la práctica del banco no se lo vuelva a servir.
 * L63 · Y lo que erró en una materia propia, que sí puede volver.
 */
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { claveDeTema } from '@/lib/programas-compartidos-banco'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

export const DIAS_DE_TAREAS_QUE_NO_SE_REPITEN = 180
export const MAXIMO_DE_ENUNCIADOS_DE_TAREAS = 60
/** Cuántas respuestas se leen antes de filtrar por tema (el filtro compara nombres sin acentos ni mayúsculas). */
const RESPUESTAS_QUE_SE_LEEN = 400

/** L63 · Los enunciados de esa materia propia que contestó mal la última vez que le tocaron. Si falla, `[]`. */
export async function enunciadosErradosEnLaMateria(userId: string, materiaId: number): Promise<string[]> {
  try {
    const filas = (await sql`
      SELECT a.question_text, a.is_correct
      FROM quiz_answers a
      JOIN quiz_attempts q ON q.id = a.quiz_attempt_id
      WHERE q.user_id = ${userId} AND q.materia_personal_id = ${materiaId}
      ORDER BY q.completed_at DESC, a.id DESC
      LIMIT ${RESPUESTAS_QUE_SE_LEEN}
    `) as { question_text: string | null; is_correct: boolean | null }[]
    const ultima = new Map<string, boolean | null>()
    for (const f of filas) if (f.question_text && !ultima.has(f.question_text)) ultima.set(f.question_text, f.is_correct)
    return [...ultima].filter(([, bien]) => bien === false).map(([enunciado]) => enunciado)
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'banco_erradas' })
    return []
  }
}

/** Los enunciados de sus intentos de tareas, los más nuevos primero; con `temas`, solo los de esos nombres. Si falla, `[]`. */
export async function enunciadosRespondidosEnTareas(userId: string, temas?: readonly string[]): Promise<string[]> {
  try {
    const filas = (await sql`
      SELECT a.question_text, a.topic_name
      FROM quiz_answers a
      JOIN quiz_attempts q ON q.id = a.quiz_attempt_id
      WHERE q.user_id = ${userId} AND q.assignment_id IS NOT NULL
        AND q.completed_at >= NOW() - make_interval(days => ${DIAS_DE_TAREAS_QUE_NO_SE_REPITEN})
      ORDER BY q.completed_at DESC, a.id DESC
      LIMIT ${RESPUESTAS_QUE_SE_LEEN}
    `) as { question_text: string | null; topic_name: string | null }[]
    const claves = temas ? new Set(temas.map((t) => claveDeTema(t))) : null
    return filas
      .filter((f) => !claves || claves.has(claveDeTema(String(f.topic_name ?? ''))))
      .map((f) => String(f.question_text ?? ''))
      .filter(Boolean)
      .slice(0, MAXIMO_DE_ENUNCIADOS_DE_TAREAS)
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: '/api/generate-quiz', operation: 'banco_tareas_respondidas' })
    return []
  }
}
