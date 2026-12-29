import { sql } from '@/lib/db'
import { esDiagnostico } from '@/lib/fue-diagnostico-sql'
import { conIdsUnicos } from '@/lib/ids-de-preguntas'
import { conLaMarca, noCuenta, quedaAlgunaQueCuente } from '@/lib/no-contar'
import { consultaDeRecalculo } from '@/lib/recalcular-intento-server'
import type { ResumenDelRecalculo } from '@/lib/clave-cambiada'

/**
 * EQE5.2 (J10) · La marca y las notas, en UNA transacción. Cada paso que escribe exige que la tarea siga como se leyó
 * (`questions = antes`), así dos pedidos a la vez no descuentan dos veces.
 */
export type ResultadoDeNoContar =
  | { ok: true; questions: unknown[]; recalculo: ResumenDelRecalculo }
  | { ok: false; motivo: 'no-encontrada' | 'sin-pregunta' | 'diagnostico' | 'ninguna-contaria' | 'cambio' }

const SIN_CAMBIOS: ResumenDelRecalculo = { notas: 0, subieron: 0, bajaron: 0, porCorregir: 0, quedaron: 0, distintas: 0 }

export async function marcarNoContar(teacherId: string, quizId: number, preguntaId: string, marcada: boolean): Promise<ResultadoDeNoContar> {
  const [fila] = (await sql`
    SELECT q.questions, to_jsonb(q) ->> 'tipo' AS tipo,
           EXISTS (SELECT 1 FROM classroom_assignments a JOIN quiz_attempts att ON att.assignment_id = a.id WHERE a.teacher_quiz_id = q.id) AS rendida
    FROM teacher_quizzes q WHERE q.id = ${quizId} AND q.user_id = ${teacherId} LIMIT 1
  `) as { questions: unknown; tipo: string | null; rendida: boolean }[]
  if (!fila) return { ok: false, motivo: 'no-encontrada' }
  if (fila.tipo === 'diagnostico') return { ok: false, motivo: 'diagnostico' }
  const preguntas = conIdsUnicos(Array.isArray(fila.questions) ? (fila.questions as { id?: unknown }[]) : [])
  const actual = preguntas.find((p) => String(p.id) === preguntaId)
  if (!actual) return { ok: false, motivo: 'sin-pregunta' }
  if (noCuenta(actual) === marcada) return { ok: true, questions: preguntas, recalculo: SIN_CAMBIOS }
  // Sin entregas colgando no es la tarea vigente (una pestaña vieja, después de guardar una copia): marcarla no haría nada.
  if (marcada && !fila.rendida) return { ok: false, motivo: 'cambio' }
  const nuevas = preguntas.map((p) => (p === actual ? conLaMarca(p, marcada) : p))
  if (!quedaAlgunaQueCuente(nuevas)) return { ok: false, motivo: 'ninguna-contaria' }

  const antes = JSON.stringify(fila.questions)
  const delta = marcada ? -1 : 1
  const resultados = (await sql.transaction([
    sql`SELECT q.id FROM teacher_quizzes q WHERE q.id = ${quizId} AND q.user_id = ${teacherId} FOR UPDATE`,
    sql`
      SELECT att.id FROM quiz_attempts att
      JOIN classroom_assignments a ON a.id = att.assignment_id
      WHERE a.teacher_quiz_id = ${quizId}
      ORDER BY att.id FOR UPDATE OF att
    `,
    // Las que cuentan: una menos (o una más) para todos, la hayan respondido o no.
    sql`
      UPDATE quiz_attempts att SET total_questions = att.total_questions + ${delta}::int
      FROM classroom_assignments a, classrooms c, teacher_quizzes q
      WHERE att.assignment_id = a.id AND c.id = att.classroom_id AND c.teacher_id = ${teacherId}
        AND q.id = a.teacher_quiz_id AND q.id = ${quizId} AND q.user_id = ${teacherId} AND q.questions = ${antes}::jsonb
    `,
    // Solo la marca: lo que respondió, y lo que la docente corrigió a mano, queda como está.
    sql`
      UPDATE quiz_answers x
         SET answer_payload = CASE WHEN ${marcada}::boolean THEN COALESCE(x.answer_payload, '{}'::jsonb) || '{"noCuenta": true}'::jsonb
                                   ELSE NULLIF(x.answer_payload - 'noCuenta', '{}'::jsonb) END
      FROM quiz_attempts att, classroom_assignments a, classrooms c, teacher_quizzes q
      WHERE x.quiz_attempt_id = att.id AND x.question_id = ${preguntaId}
        AND att.assignment_id = a.id AND c.id = att.classroom_id AND c.teacher_id = ${teacherId}
        AND q.id = a.teacher_quiz_id AND q.id = ${quizId} AND q.user_id = ${teacherId} AND q.questions = ${antes}::jsonb
    `,
    consultaDeRecalculo(teacherId, [], quizId),
    sql`
      UPDATE teacher_quizzes SET questions = ${JSON.stringify(nuevas)}, updated_at = NOW()
      WHERE id = ${quizId} AND user_id = ${teacherId} AND questions = ${antes}::jsonb
      RETURNING id
    `,
  ])) as unknown[][]

  if ((resultados[5]?.length ?? 0) === 0) return { ok: false, motivo: 'cambio' }
  const recalculo = { ...SIN_CAMBIOS }
  for (const r of (resultados[4] ?? []) as { score: unknown; antes: unknown }[]) {
    const diferencia = Number(r.score) - Number(r.antes ?? 0)
    if (Math.abs(diferencia) < 0.005) continue
    recalculo.notas += 1
    if (diferencia > 0) recalculo.subieron += 1
    else recalculo.bajaron += 1
  }
  return { ok: true, questions: nuevas, recalculo }
}

/** ¿La rindió alguien? Solo entonces la revisión ofrece «No contar» (nunca en un diagnóstico). */
export async function fueRendida(teacherId: string, quizId: number): Promise<boolean> {
  const filas = (await sql`
    SELECT 1 FROM teacher_quizzes q
    JOIN classroom_assignments a ON a.teacher_quiz_id = q.id
    JOIN quiz_attempts att ON att.assignment_id = a.id
    WHERE q.id = ${quizId} AND q.user_id = ${teacherId} AND NOT ${esDiagnostico('att', 'q')}
    LIMIT 1
  `) as unknown[]
  return filas.length > 0
}

/**
 * Para la transacción que guarda una entrega: la tarea tiene que tener las mismas marcas con las que se corrigió. Si cambiaron en
 * el medio, el cast falla, no se guarda nada y el reintento corrige de nuevo. `FOR SHARE` espera a un «No contar» en curso.
 */
export function guardaDeMarcas(assignmentId: number, sinContar: readonly string[]) {
  return sql`
    SELECT CASE
             WHEN NOT (
               ARRAY(SELECT e ->> 'id' FROM jsonb_array_elements(q.questions) e WHERE e -> 'noCuenta' = 'true'::jsonb) <@ ${sinContar}::text[]
               AND ARRAY(SELECT e ->> 'id' FROM jsonb_array_elements(q.questions) e WHERE e -> 'noCuenta' = 'true'::jsonb) @> ${sinContar}::text[]
             )
             THEN ('cambiaron-las-que-cuentan-' || q.id)::int
           END AS marcas
    FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${assignmentId}
    FOR SHARE OF q
  `
}

/** ¿Esa pregunta de la tarea no cuenta? Para no anotarla en «A reforzar» cuando el alumno pide que se la expliquen. */
export async function esPreguntaQueNoCuenta(assignmentId: number, preguntaId: string): Promise<boolean> {
  const filas = (await sql`
    SELECT 1 FROM classroom_assignments a
    JOIN teacher_quizzes q ON q.id = a.teacher_quiz_id
    WHERE a.id = ${assignmentId}
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.questions) = 'array' THEN q.questions ELSE '[]'::jsonb END) e
        WHERE e ->> 'id' = ${preguntaId} AND e -> 'noCuenta' = 'true'::jsonb
      )
    LIMIT 1
  `) as unknown[]
  return filas.length > 0
}
