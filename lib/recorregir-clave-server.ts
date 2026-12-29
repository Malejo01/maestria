import { sql } from '@/lib/db'
import { noCuenta } from '@/lib/no-contar'
import { consultaDeRecalculo } from '@/lib/recalcular-intento-server'
import type { ResumenDelRecalculo } from '@/lib/clave-cambiada'
import { OTRA_VERSION, recorregirFila, type FilaPorRecorregir } from '@/lib/recorregir-clave'
import type { Question } from '@/lib/types'

/**
 * EQE2.3 · Las notas ya puestas, cuando la docente corrige una respuesta correcta que estaba mal.
 *
 * Se leen las respuestas guardadas de esas preguntas y se arma UN lote para la transacción de quien llama: bloquear los
 * intentos, cambiar las respuestas y rehacer la cuenta. Si entre la lectura y el lote la docente revisó una de esas
 * respuestas, manda lo que ella puso (`is_correct` ya no es el que se leyó y esa fila no se toca).
 */

type Consulta = ReturnType<typeof sql>
type FilaLeida = FilaPorRecorregir & { id: number; intento_id: number; question_id: string }

export interface LoteDeRecalculo {
  /** Vacío si no hay nada que cambiar. */
  pasos: Consulta[]
  /** Lee el resultado del último paso del lote. */
  resumir: (delUltimoPaso: unknown[]) => Omit<ResumenDelRecalculo, 'distintas'>
}

const NADA = { notas: 0, subieron: 0, bajaron: 0, porCorregir: 0, quedaron: 0 }

export async function loteDeRecalculo(teacherId: string, quizId: number, preguntas: ReadonlyMap<string, Question>): Promise<LoteDeRecalculo | null> {
  if (preguntas.size === 0) return null
  const filas = (await sql`
    SELECT x.id, x.quiz_attempt_id AS intento_id, x.question_id, x.question_text, x.question_type, x.options, x.selected_answer,
           x.correct_answer, x.answer_payload, x.is_correct, x.explanation
    FROM classroom_assignments a
    JOIN classrooms c ON c.id = a.classroom_id AND c.teacher_id = ${teacherId}
    JOIN quiz_attempts att ON att.assignment_id = a.id AND att.classroom_id = a.classroom_id
    JOIN quiz_answers x ON x.quiz_attempt_id = att.id
    WHERE a.teacher_quiz_id = ${quizId} AND x.question_id = ANY(${[...preguntas.keys()]}::text[])
  `) as FilaLeida[]

  let quedaron = 0
  const cambios = filas.flatMap((fila) => {
    const nueva = recorregirFila(fila, preguntas.get(fila.question_id)!)
    if (nueva === OTRA_VERSION) quedaron += 1
    return nueva && nueva !== OTRA_VERSION ? [{ fila, nueva }] : []
  })
  if (cambios.length === 0) return { pasos: [], resumir: () => ({ ...NADA, quedaron }) }
  const intentos = [...new Set(cambios.map((c) => Number(c.fila.intento_id)))].sort((a, b) => a - b)
  const porCorregir = cambios.filter((c) => c.nueva.isCorrect === null && c.fila.is_correct !== null && !noCuenta(c.fila.answer_payload)).length

  return {
    pasos: [
      sql`SELECT att.id FROM quiz_attempts att WHERE att.id = ANY(${intentos}::int[]) ORDER BY att.id FOR UPDATE`,
      sql`
        UPDATE quiz_answers x
           SET is_correct = t.es_correcta, correct_answer = t.correcta, answer_payload = NULLIF((COALESCE(t.payload::jsonb, '{}'::jsonb) - 'noCuenta') || jsonb_strip_nulls(jsonb_build_object('noCuenta', x.answer_payload -> 'noCuenta')), '{}'::jsonb), explanation = t.explicacion
          FROM unnest(
            ${cambios.map((c) => Number(c.fila.id))}::int[], ${cambios.map((c) => c.fila.is_correct)}::boolean[],
            ${cambios.map((c) => c.nueva.isCorrect)}::boolean[], ${cambios.map((c) => c.nueva.correctAnswer)}::int[],
            ${cambios.map((c) => (c.nueva.payload ? JSON.stringify(c.nueva.payload) : null))}::text[], ${cambios.map((c) => c.nueva.explicacion)}::text[],
            ${cambios.map((c) => marcaDe(c.fila.answer_payload))}::text[]
          ) AS t(id, antes, es_correcta, correcta, payload, explicacion, marca)
         WHERE x.id = t.id AND x.is_correct IS NOT DISTINCT FROM t.antes
           AND x.answer_payload -> 'corregidaPorDocente' ->> 'el' IS NOT DISTINCT FROM t.marca
      `,
      consultaDeRecalculo(teacherId, intentos),
    ],
    resumir: (filasRecalculadas) => {
      const resumen = { ...NADA, porCorregir, quedaron }
      for (const f of filasRecalculadas as { score: unknown; antes: unknown }[]) {
        const diferencia = Number(f.score) - Number(f.antes ?? 0)
        if (Math.abs(diferencia) < 0.005) continue
        resumen.notas += 1
        if (diferencia > 0) resumen.subieron += 1
        else resumen.bajaron += 1
      }
      return resumen
    },
  }
}

/** Cuándo la revisó la docente (o `null`): si cambió desde que se leyó, la fila no se toca. */
function marcaDe(payload: unknown): string | null {
  const marca = (payload as { corregidaPorDocente?: { el?: unknown } } | null)?.corregidaPorDocente
  return typeof marca?.el === 'string' ? marca.el : null
}

export const sumarResumenes = (a: Omit<ResumenDelRecalculo, 'distintas'>, b: Omit<ResumenDelRecalculo, 'distintas'>) => ({
  notas: a.notas + b.notas, subieron: a.subieron + b.subieron, bajaron: a.bajaron + b.bajaron, porCorregir: a.porCorregir + b.porCorregir,
  // La segunda pasada vuelve a leer las mismas: no se suman.
  quedaron: b.quedaron,
})
export const SIN_RECALCULO = NADA
