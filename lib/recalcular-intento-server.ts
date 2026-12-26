import { sql } from '@/lib/db'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'

/**
 * EQB1.1 · La única cuenta del intento cuando la docente cambia una respuesta (revisar una corta, confirmar un ensayo).
 *
 * Una sola transacción (el driver HTTP de Neon manda todo junto, sin lecturas en el medio):
 *  1. `FOR UPDATE` sobre el intento: otra revisión del mismo intento espera hasta que ésta termine;
 *  2. lo que cambia la respuesta (lo arma quien llama, DESPUÉS del bloqueo);
 *  3. el intento, recalculado ahí mismo DESDE LAS RESPUESTAS GUARDADAS y con `total_questions`: lo sin responder (sin fila)
 *     cuenta como error, lo sin calificar (`is_correct` nulo) sale del denominador, la nota es 0 a 10 con dos decimales y
 *     aprueba con `NOTA_DE_APROBACION`. El UPDATE filtra por la docente (`classrooms.teacher_id`).
 */
export async function recalcularIntentoEnTransaccion(
  teacherId: string,
  intentoId: number,
  entre: () => PromiseLike<unknown>[],
): Promise<{ score: number; passed: boolean }> {
  const bloqueo = sql`SELECT att.id FROM quiz_attempts att WHERE att.id = ${intentoId} FOR UPDATE`
  const medio = entre()
  const recalculo = sql`
      WITH r AS (
        SELECT GREATEST(COALESCE(att.total_questions, 0), COUNT(x.id))::int AS total,
               (COUNT(*) FILTER (WHERE x.is_correct IS TRUE))::int AS bien,
               (COUNT(*) FILTER (WHERE x.is_correct IS NULL AND x.id IS NOT NULL))::int AS sin
        FROM quiz_attempts att
        LEFT JOIN quiz_answers x ON x.quiz_attempt_id = att.id
        WHERE att.id = ${intentoId}
        GROUP BY att.id
      ), s AS (
        SELECT total, LEAST(sin, total) AS sin, bien FROM r
      ), k AS (
        SELECT total, sin, LEAST(bien, total - sin) AS bien FROM s
      ), n AS (
        SELECT sin, bien, GREATEST(total - bien - sin, 0) AS mal,
               CASE WHEN total - sin > 0 THEN ROUND(bien::numeric / (total - sin) * 10, 2) ELSE 0 END AS nota
        FROM k
      )
      UPDATE quiz_attempts
      SET correct_answers = n.bien, incorrect_answers = n.mal, ungraded_answers = n.sin,
          score = n.nota, passed = n.nota >= ${NOTA_DE_APROBACION}
      FROM n
      WHERE quiz_attempts.id = ${intentoId}
        AND EXISTS (SELECT 1 FROM classrooms c WHERE c.id = quiz_attempts.classroom_id AND c.teacher_id = ${teacherId})
      RETURNING quiz_attempts.score, quiz_attempts.passed
    `
  const resultados = (await sql.transaction([bloqueo, ...medio, recalculo] as never)) as Record<string, unknown>[][]
  const intento = resultados[resultados.length - 1]?.[0]
  if (!intento) throw new Error('No se pudo recalcular el intento')
  return { score: Number(intento.score), passed: Boolean(intento.passed) }
}
