/**
 * L11-1 · Lo que la persona ya respondió en tareas, para que la práctica del banco no se lo vuelva a servir.
 */
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { claveDeTema } from '@/lib/programas-compartidos-banco'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

export const DIAS_DE_TAREAS_QUE_NO_SE_REPITEN = 180
export const MAXIMO_DE_ENUNCIADOS_DE_TAREAS = 60
/** Cuántas respuestas se leen antes de filtrar por tema (el filtro compara nombres sin acentos ni mayúsculas). */
const RESPUESTAS_QUE_SE_LEEN = 400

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
