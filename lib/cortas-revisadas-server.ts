import { sql } from '@/lib/db'
import { NOTA_DE_APROBACION } from '@/lib/answer-grading'
import {
  estadoDeLaCorta,
  leerCorreccionIa,
  leerMarcaDelDocente,
  payloadRevisado,
  valeComoAcierto,
  type CorreccionIa,
  type EstadoDeLaCorta,
  type MarcaDelDocente,
  type Valoracion,
} from '@/lib/cortas-revisadas'

/**
 * BO3 · Las respuestas cortas de las tareas de la docente que corrigió la IA (o que quedaron sin corregir): verlas,
 * cambiarles la corrección y recalcular el intento. Sin migración: la marca de la docente y lo que dijo la IA van en
 * `answer_payload`. Solo se ven las de grupos de la docente (`classrooms.teacher_id`, BL1).
 *
 * Lo que se recalcula al revisar: `quiz_answers.is_correct` y la cuenta del intento (`correct_answers`,
 * `incorrect_answers`, `ungraded_answers`, `score`, `passed`). El informe de la tarea, el diagnóstico y «Cómo le va en
 * cada tema» leen esas dos tablas en vivo, así que se actualizan solos. `student_misconceptions` (los errores
 * detectados al entregar) no se toca.
 */

export interface CortaParaRevisar {
  respuestaId: number
  intentoId: number
  /** CE3 · La tarea (`classroom_assignments.id`): dos tareas con el mismo título y la misma consigna no se mezclan. */
  assignmentId: number
  alumno: string
  grupo: string
  tarea: string
  consigna: string
  respuesta: string
  aceptadas: string[]
  estado: Exclude<EstadoDeLaCorta, 'sola'>
  /** Lo que dijo la IA y su motivo (`null` si es de antes de guardarlo o si no corrigió). */
  ia: CorreccionIa | null
  /** Lo que vale hoy en la nota: `null` si quedó sin calificar. */
  correcta: boolean | null
  marca: MarcaDelDocente | null
  respondidaEl: string
}

type Fila = Record<string, unknown>

const TOPE = 200

/**
 * De dónde salen las cortas de la docente: de sus grupos (`c.teacher_id`), de TAREAS (`asg`: la práctica extra de un
 * grupo la escribe el cliente y no se le cree) y sin los ensayos ni los tipos de Moodle guardados como corta
 * (`answer_payload ->> 'tipo'`), que van por la cola de W5. `$1` es siempre el id de la docente.
 */
const DE_LA_DOCENTE = `
  FROM quiz_answers a
  JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
  JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = $1
  JOIN classroom_assignments asg ON asg.id = att.assignment_id
  JOIN teacher_quizzes q ON q.id = asg.teacher_quiz_id
  LEFT JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id
  LEFT JOIN users u ON u.id = att.user_id
  WHERE a.question_type = 'short_answer'
    AND a.answer_payload ->> 'tipo' IS NULL`

/**
 * BO3e · La marca de la docente cuenta solo si es válida, igual que `leerMarcaDelDocente`: un objeto con una valoración
 * conocida. Una clave presente con otra cosa (un texto, una valoración rara) no la saca de la espera.
 *
 * BO3f · Envuelta en COALESCE: sin la clave, `jsonb_typeof(...)` y `->>` dan NULL, la expresión entera daba NULL,
 * `NOT NULL` también, y el WHERE descartaba justo las cortas sin revisar (Hoy en 0 y la lista vacía).
 */
export const MARCA_VALIDA = `COALESCE(jsonb_typeof(a.answer_payload->'corregidaPorDocente') = 'object' AND a.answer_payload->'corregidaPorDocente'->>'valoracion' IN ('bien','parcial','mal'), false)`

/**
 * LA definición de «espera la mirada de la docente» (la misma de `esperaRevisionDeLaFila` en `cortas-revisadas.ts`):
 * no quedó correcta y ella todavía no la revisó. La usan, con este mismo texto, el contador de «Hoy» y la lista.
 */
export const CONDICION_ESPERA = `a.is_correct IS NOT TRUE AND NOT ${MARCA_VALIDA}`

/** Lo que se muestra pero no espera: las ya revisadas y las que la IA dio por buenas (se pueden cambiar, no avisan). */
const CONDICION_VISIBLE_SIN_ESPERAR = `(${MARCA_VALIDA} OR a.answer_payload ? 'correccionIa')`

const COLUMNAS = `SELECT a.id AS respuesta_id, a.question_text, a.answer_payload, a.is_correct, a.created_at,
       att.id AS intento_id, att.user_id, asg.id AS asignacion_id,
       COALESCE(m.display_name, u.name, 'Alumno') AS alumno, c.name AS grupo, q.title`

function armar(f: Fila): CortaParaRevisar | null {
  const payload = (f.answer_payload ?? {}) as { selectedText?: unknown; acceptedAnswers?: unknown }
  const correcta = typeof f.is_correct === 'boolean' ? f.is_correct : null
  const estado = estadoDeLaCorta(payload, correcta)
  if (estado === 'sola') return null
  return {
    respuestaId: Number(f.respuesta_id),
    intentoId: Number(f.intento_id),
    assignmentId: Number(f.asignacion_id),
    alumno: String(f.alumno),
    grupo: String(f.grupo),
    tarea: String(f.title),
    consigna: String(f.question_text ?? ''),
    respuesta: typeof payload.selectedText === 'string' ? payload.selectedText : '',
    aceptadas: Array.isArray(payload.acceptedAnswers) ? payload.acceptedAnswers.filter((x): x is string => typeof x === 'string') : [],
    estado,
    ia: leerCorreccionIa(payload),
    correcta,
    marca: leerMarcaDelDocente(payload),
    respondidaEl: new Date(f.created_at as string).toISOString(),
  }
}

/**
 * Las cortas por mirar: primero las que esperan (hasta `TOPE`, las más nuevas) y después las ya revisadas o que la IA dio
 * por buenas (hasta `TOPE`). Son dos lecturas para que las que esperan nunca se pierdan detrás de las otras.
 */
export async function cortasParaRevisar(teacherId: string): Promise<CortaParaRevisar[]> {
  const [esperan, otras] = (await Promise.all([
    sql.query(`${COLUMNAS} ${DE_LA_DOCENTE} AND ${CONDICION_ESPERA} ORDER BY a.created_at DESC LIMIT ${TOPE}`, [teacherId]),
    sql.query(`${COLUMNAS} ${DE_LA_DOCENTE} AND NOT (${CONDICION_ESPERA}) AND ${CONDICION_VISIBLE_SIN_ESPERAR} ORDER BY a.created_at DESC LIMIT ${TOPE}`, [teacherId]),
  ])) as Fila[][]
  return [...esperan, ...otras].map(armar).filter((c): c is CortaParaRevisar => c !== null)
}

/** Cuántas esperan revisión (para «Hoy»): con la misma condición y el mismo origen que la lista, sin tope. */
export async function contarCortasParaRevisar(teacherId: string): Promise<number> {
  const [fila] = (await sql.query(`SELECT COUNT(*)::int AS n ${DE_LA_DOCENTE} AND ${CONDICION_ESPERA}`, [teacherId])) as Fila[]
  return Number(fila?.n ?? 0)
}

/** Una, solo si es de un grupo de la docente (y espera, se puede cambiar o la IA la dio por buena). */
export async function cortaDeLaDocente(teacherId: string, respuestaId: number): Promise<CortaParaRevisar | null> {
  const [f] = (await sql.query(
    `${COLUMNAS} ${DE_LA_DOCENTE} AND a.id = $2 AND (${CONDICION_ESPERA} OR ${CONDICION_VISIBLE_SIN_ESPERAR}) LIMIT 1`,
    [teacherId, respuestaId],
  )) as Fila[]
  return f ? armar(f) : null
}

/**
 * Aplica la revisión: la respuesta (`is_correct` y la marca en el payload) y la cuenta del intento.
 *
 * Una sola transacción de tres pasos (el driver HTTP de Neon las manda juntas, sin lecturas en el medio):
 *  1. `FOR UPDATE` sobre el intento: otra revisión del mismo intento espera acá hasta que ésta termine;
 *  2. la respuesta;
 *  3. el intento, recalculado ahí mismo DESDE LAS RESPUESTAS GUARDADAS (no con un delta leído antes): dos revisiones que
 *     se cruzan no pueden descuadrar la cuenta. Es la misma cuenta que `save-result`: lo sin responder cuenta como
 *     error, lo sin calificar (`is_correct` nulo) sale del denominador, la nota es 0 a 10 con dos decimales y aprueba
 *     con `NOTA_DE_APROBACION`.
 * Repetirla o cambiarla deja siempre lo último.
 */
export async function revisarCorta(
  teacherId: string,
  corta: CortaParaRevisar,
  valoracion: Valoracion,
  nota: string | null,
  ahora: Date = new Date(),
): Promise<{ correcta: boolean; nota: number; aprobado: boolean }> {
  const [actual] = (await sql`
    SELECT a.answer_payload
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    WHERE a.id = ${corta.respuestaId}
  `) as Fila[]
  // Defensa en profundidad: aunque quien llama ya verificó, no se escribe nada de una respuesta que no es de la docente.
  if (!actual) throw new Error('La respuesta no es de un grupo de esta docente')
  const correcta = valeComoAcierto(valoracion)
  const payload = payloadRevisado(actual.answer_payload, valoracion, nota, ahora)
  const resultados = (await sql.transaction([
    sql`SELECT att.id FROM quiz_attempts att WHERE att.id = ${corta.intentoId} FOR UPDATE`,
    sql`
      UPDATE quiz_answers SET is_correct = ${correcta}, answer_payload = ${JSON.stringify(payload)}::jsonb
      WHERE id = ${corta.respuestaId}
        AND EXISTS (SELECT 1 FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId} WHERE att.id = quiz_answers.quiz_attempt_id)
    `,
    sql`
      WITH r AS (
        SELECT GREATEST(COALESCE(att.total_questions, 0), COUNT(x.id))::int AS total,
               (COUNT(*) FILTER (WHERE x.is_correct IS TRUE))::int AS bien,
               (COUNT(*) FILTER (WHERE x.is_correct IS NULL AND x.id IS NOT NULL))::int AS sin
        FROM quiz_attempts att
        LEFT JOIN quiz_answers x ON x.quiz_attempt_id = att.id
        WHERE att.id = ${corta.intentoId}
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
      WHERE quiz_attempts.id = ${corta.intentoId}
        AND EXISTS (SELECT 1 FROM classrooms c WHERE c.id = quiz_attempts.classroom_id AND c.teacher_id = ${teacherId})
      RETURNING quiz_attempts.score, quiz_attempts.passed
    `,
  ])) as Fila[][]
  const intento = resultados[2]?.[0]
  if (!intento) throw new Error('No se pudo recalcular el intento')
  return { correcta, nota: Number(intento.score), aprobado: Boolean(intento.passed) }
}
