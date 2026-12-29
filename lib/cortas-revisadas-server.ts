import { sql } from '@/lib/db'
import { recalcularIntentoEnTransaccion } from '@/lib/recalcular-intento-server'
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
import type { FiltroDeRevision } from '@/lib/revision-del-alumno'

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
  /** Para no mezclar homónimos al contar lo que le falta a cada uno. */
  alumnoId?: string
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
  /** EQE2.1: lo que suma cuando no es entero o nada. */
  puntaje?: number
  respondidaEl: string
}

type Fila = Record<string, unknown>

const TOPE = 200

/**
 * De dónde salen las cortas de la docente: de sus grupos (`c.teacher_id`), de TAREAS (`asg`: la práctica extra de un
 * grupo la escribe el cliente y no se le cree) y sin los ensayos ni los tipos de Moodle guardados como corta
 * (`answer_payload ->> 'tipo'`), que van por la cola de W5. `$1` es siempre el id de la docente.
 * EQB39.1 · Sólo de miembros activos: lo de quien ya no está no se cuenta ni se muestra (no se borra: si vuelve, reaparece).
 */
const DE_LA_DOCENTE = `
  FROM quiz_answers a
  JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
  JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = $1
  JOIN classroom_assignments asg ON asg.id = att.assignment_id
  JOIN teacher_quizzes q ON q.id = asg.teacher_quiz_id
  JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id AND m.status = 'active' AND m.user_id <> c.teacher_id
  LEFT JOIN users u ON u.id = att.user_id
  WHERE a.question_type = 'short_answer'
    AND a.answer_payload ->> 'tipo' IS NULL
    AND a.answer_payload -> 'noCuenta' IS NULL`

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
 * no quedó correcta, o la IA la dio por parcial y le resta nota (EQE2.1), y ella todavía no la revisó. La usan, con este mismo texto, el contador de «Hoy» y la lista.
 */
export const CONDICION_ESPERA = `(a.is_correct IS NOT TRUE OR COALESCE(a.answer_payload->'correccionIa'->'parcial' = 'true'::jsonb AND jsonb_typeof(a.answer_payload->'puntaje') = 'number', false)) AND NOT ${MARCA_VALIDA}`

/** Lo que se muestra pero no espera: las ya revisadas y las que la IA dio por buenas (se pueden cambiar, no avisan). */
const CONDICION_VISIBLE_SIN_ESPERAR = `(${MARCA_VALIDA} OR a.answer_payload ? 'correccionIa')`

const COLUMNAS = `SELECT a.id AS respuesta_id, a.question_index, a.question_text, a.answer_payload, a.is_correct, a.created_at,
       att.id AS intento_id, att.user_id, asg.id AS asignacion_id,
       COALESCE(m.display_name, u.name, 'Alumno') AS alumno, c.name AS grupo, q.title`

function armar(f: Fila): CortaParaRevisar | null {
  const payload = (f.answer_payload ?? {}) as { selectedText?: unknown; acceptedAnswers?: unknown; puntaje?: unknown }
  const correcta = typeof f.is_correct === 'boolean' ? f.is_correct : null
  const estado = estadoDeLaCorta(payload, correcta)
  if (estado === 'sola') return null
  return {
    respuestaId: Number(f.respuesta_id),
    intentoId: Number(f.intento_id),
    assignmentId: Number(f.asignacion_id),
    alumnoId: String(f.user_id),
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
    ...(typeof payload.puntaje === 'number' ? { puntaje: payload.puntaje } : {}),
    respondidaEl: new Date(f.created_at as string).toISOString(),
  }
}

/**
 * L44 · C568: las respuestas de un intento se guardan con la misma hora, así que «las más nuevas» no dice su orden. La
 * consulta sigue eligiendo por hora; lo elegido queda por tarea (la de la respuesta más nueva primero) y, adentro, como en la tarea.
 */
function enOrdenDeLaTarea(filas: Fila[]): Fila[] {
  const tareas = [...new Set(filas.map((f) => Number(f.asignacion_id)))]
  const lugar = new Map(tareas.map((id, i) => [id, i]))
  return [...filas].sort(
    (a, b) => lugar.get(Number(a.asignacion_id))! - lugar.get(Number(b.asignacion_id))! || Number(a.question_index) - Number(b.question_index),
  )
}

/**
 * Las cortas por mirar: primero las que esperan (hasta `TOPE`, las más nuevas) y después las ya revisadas o que la IA dio
 * por buenas (hasta `TOPE`). Son dos lecturas para que las que esperan nunca se pierdan detrás de las otras.
 * EQB37.2 · Con `filtro` (un alumno en una tarea), el tope se aplica después de filtrar.
 */
export async function cortasParaRevisar(teacherId: string, filtro?: FiltroDeRevision | null): Promise<CortaParaRevisar[]> {
  // Van escritas en las dos consultas, con NULL sin filtro: en `.query(` no se interpola nada nuevo (LS301).
  const valores = [teacherId, filtro?.alumnoId ?? null, filtro?.asignacionId ?? null]
  const [esperan, otras] = (await Promise.all([
    sql.query(`${COLUMNAS} ${DE_LA_DOCENTE} AND ($2::text IS NULL OR att.user_id = $2) AND ($3::int IS NULL OR asg.id = $3) AND ${CONDICION_ESPERA} ORDER BY a.created_at DESC LIMIT ${TOPE}`, valores),
    sql.query(`${COLUMNAS} ${DE_LA_DOCENTE} AND ($2::text IS NULL OR att.user_id = $2) AND ($3::int IS NULL OR asg.id = $3) AND NOT (${CONDICION_ESPERA}) AND ${CONDICION_VISIBLE_SIN_ESPERAR} ORDER BY a.created_at DESC LIMIT ${TOPE}`, valores),
  ])) as Fila[][]
  return [...enOrdenDeLaTarea(esperan), ...enOrdenDeLaTarea(otras)].map(armar).filter((c): c is CortaParaRevisar => c !== null)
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
 * EQB40.2 · Para explicar un 404: ¿la corta es de un grupo de la docente pero de alguien que ya no está? Sólo se
 * pregunta cuando `cortaDeLaDocente` no la encontró.
 */
export async function esDeAlguienQueYaNoEsta(teacherId: string, respuestaId: number): Promise<boolean> {
  const filas = (await sql`
    SELECT 1
    FROM quiz_answers a
    JOIN quiz_attempts att ON att.id = a.quiz_attempt_id
    JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId}
    JOIN classroom_assignments asg ON asg.id = att.assignment_id
    LEFT JOIN classroom_members m ON m.classroom_id = c.id AND m.user_id = att.user_id
    WHERE a.id = ${respuestaId} AND a.question_type = 'short_answer' AND m.status IS DISTINCT FROM 'active'
    LIMIT 1
  `) as Fila[]
  return filas.length > 0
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
  /** EQE2.1: cuánto vale un «Parcial» (sin dato, la mitad). */
  puntaje?: number,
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
  const payload = payloadRevisado(actual.answer_payload, valoracion, nota, ahora, puntaje)
  const intento = await recalcularIntentoEnTransaccion(teacherId, corta.intentoId, () => [
    sql`
      UPDATE quiz_answers SET is_correct = ${correcta}, answer_payload = (${JSON.stringify(payload)}::jsonb - 'noCuenta') || jsonb_strip_nulls(jsonb_build_object('noCuenta', answer_payload -> 'noCuenta'))
      WHERE id = ${corta.respuestaId}
        AND EXISTS (SELECT 1 FROM quiz_attempts att JOIN classrooms c ON c.id = att.classroom_id AND c.teacher_id = ${teacherId} WHERE att.id = quiz_answers.quiz_attempt_id)
    `,
  ])
  return { correcta, nota: intento.score, aprobado: intento.passed }
}
