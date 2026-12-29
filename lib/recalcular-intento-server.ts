import { sql } from '@/lib/db'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'

/**
 * EQB1.1 · La única cuenta del intento cuando la docente cambia una respuesta (revisar una corta, confirmar un ensayo).
 *
 * Una sola transacción (el driver HTTP de Neon manda todo junto, sin lecturas en el medio):
 *  1. `FOR UPDATE` sobre el intento: otra revisión del mismo intento espera hasta que ésta termine;
 *  2. lo que cambia la respuesta (lo arma quien llama, DESPUÉS del bloqueo);
 *  3. el intento, recalculado ahí mismo DESDE LAS RESPUESTAS GUARDADAS y con `total_questions`: lo sin responder (sin fila)
 *     cuenta como error, lo sin calificar (`is_correct` nulo) sale del denominador, la nota es la suma de puntajes
 *     (`answer_payload.puntaje`; sin él, 1 o 0 según `is_correct`: EQE2.1) sobre eso, de 0 a 10 con dos decimales y
 *     aprueba con `NOTA_DE_APROBACION`. El UPDATE filtra por la docente (`classrooms.teacher_id`).
 *     EQE5.2: las respuestas con `answer_payload.noCuenta` quedan afuera (su pregunta ya no está en `total_questions`).
 */
export async function recalcularIntentoEnTransaccion(
  teacherId: string,
  intentoId: number,
  entre: () => PromiseLike<unknown>[],
): Promise<{ score: number; passed: boolean }> {
  const bloqueo = sql`SELECT att.id FROM quiz_attempts att WHERE att.id = ${intentoId} FOR UPDATE`
  const medio = entre()
  const recalculo = consultaDeRecalculo(teacherId, [intentoId])
  const resultados = (await sql.transaction([bloqueo, ...medio, recalculo] as never)) as Record<string, unknown>[][]
  const intento = resultados[resultados.length - 1]?.[0]
  if (!intento) throw new Error('No se pudo recalcular el intento')
  return { score: Number(intento.score), passed: Boolean(intento.passed) }
}

/**
 * La cuenta, para uno o varios intentos (EQE2.3: al corregir una clave se recalculan todos los de la tarea). Va siempre DENTRO de una
 * transacción que ya los bloqueó. Devuelve también la nota que tenía cada uno (`antes`).
 */
export function consultaDeRecalculo(teacherId: string, ids: readonly number[], deLaTarea = 0) {
  return sql`
      WITH r AS (
        SELECT att.id, att.score AS antes, GREATEST(COALESCE(att.total_questions, 0), COUNT(x.id))::int AS total,
               (COUNT(*) FILTER (WHERE x.is_correct IS TRUE))::int AS bien,
               (COUNT(*) FILTER (WHERE x.is_correct IS NULL AND x.id IS NOT NULL))::int AS sin,
               -- EQE2.1: solo un puntaje numérico cuenta (acotado de 0 a 1); cualquier otra cosa, lo de is_correct.
               COALESCE(SUM(CASE WHEN x.is_correct IS NULL THEN 0
                                 WHEN jsonb_typeof(x.answer_payload->'puntaje') = 'number' THEN LEAST(GREATEST((x.answer_payload->>'puntaje')::numeric, 0), 1)
                                 ELSE x.is_correct::int END), 0)::numeric AS puntos
        FROM quiz_attempts att
        LEFT JOIN quiz_answers x ON x.quiz_attempt_id = att.id AND x.answer_payload -> 'noCuenta' IS NULL
        -- EQE5.2: o todos los de una tarea, sin haber leído sus ids antes (0: ninguna). UNION y no OR: con el OR se recorre toda la tabla.
        WHERE att.id IN (
          SELECT unnest(${ids}::int[])
          UNION
          SELECT t.id FROM classroom_assignments a JOIN quiz_attempts t ON t.assignment_id = a.id WHERE a.teacher_quiz_id = ${deLaTarea}::int
        )
        GROUP BY att.id
      ), s AS (
        SELECT id, antes, total, LEAST(sin, total) AS sin, bien, puntos FROM r
      ), k AS (
        SELECT id, antes, total, sin, LEAST(bien, total - sin) AS bien, LEAST(puntos, total - sin) AS puntos FROM s
      ), n AS (
        SELECT id, antes, sin, bien, GREATEST(total - bien - sin, 0) AS mal,
               CASE WHEN total - sin > 0 THEN ROUND(puntos / (total - sin) * 10, 2) ELSE 0 END AS nota
        FROM k
      )
      UPDATE quiz_attempts
      SET correct_answers = n.bien, incorrect_answers = n.mal, ungraded_answers = n.sin,
          score = n.nota, passed = n.nota >= ${NOTA_DE_APROBACION}
      FROM n
      WHERE quiz_attempts.id = n.id
        AND EXISTS (SELECT 1 FROM classrooms c WHERE c.id = quiz_attempts.classroom_id AND c.teacher_id = ${teacherId})
      RETURNING quiz_attempts.id, quiz_attempts.score, quiz_attempts.passed, n.antes
    `
}
