import { sql } from '@/lib/db'
import { LARGO_MOTIVO } from '@/lib/cortas-revisadas'
import { captureRouteFailure } from '@/lib/observability'
import { avisarFalloDeValvula } from '@/lib/valvula-de-migracion'

/**
 * AL0 · La primera selección de cada pregunta de una tarea queda fijada
 * (scripts/057-respuestas-reveladas.sql). Sin la 057 no se fija nada y /corregir
 * anda como antes de esa migración.
 */
export interface Revelada {
  seleccion: unknown
  isCorrect: boolean | null
  veredicto: string | null
}

let confirmada = false
/** Cuándo se supo por última vez que NO había tabla (para no preguntar en cada pedido). */
let sinTablaDesde = 0
const RECORDAR_EL_NO_MS = 5 * 60 * 1000

/**
 * Si la 057 corrió. Recuerda el sí para siempre y el no unos 5 minutos. Si la
 * consulta falla, se comporta como sin tabla (no da 500 y no cachea nada): la
 * corrección anda como antes de la 057.
 */
export async function tieneLa057(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada) return true
  if (sinTablaDesde && ahora - sinTablaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`SELECT to_regclass('respuestas_reveladas') AS tabla`) as { tabla: string | null }[]
    confirmada = filas[0]?.tabla !== null && filas[0]?.tabla !== undefined
    sinTablaDesde = confirmada ? 0 : ahora
    return confirmada
  } catch (error) {
    avisarFalloDeValvula('tieneLa057', error)
    return false
  }
}

/** Para los tests: olvidar lo confirmado. */
export function olvidarLa057(): void {
  confirmada = false
  sinTablaDesde = 0
}

export async function leerRevelada(userId: string, assignmentId: number, questionId: string, clave: number): Promise<Revelada | null> {
  const filas = (await sql`
    SELECT seleccion, is_correct, veredicto FROM respuestas_reveladas
    WHERE user_id = ${userId} AND assignment_id = ${assignmentId} AND question_id = ${questionId} AND intento_clave = ${clave}
    LIMIT 1
  `) as { seleccion: unknown; is_correct: boolean | null; veredicto: string | null }[]
  const f = filas[0]
  return f ? { seleccion: f.seleccion, isCorrect: f.is_correct, veredicto: f.veredicto } : null
}

/** Fija la selección si no había una; devuelve la que quedó (la primera). */
export async function fijarRevelada(userId: string, assignmentId: number, questionId: string, clave: number, r: Revelada): Promise<Revelada> {
  const insertada = (await sql`
    INSERT INTO respuestas_reveladas (user_id, assignment_id, question_id, intento_clave, seleccion, is_correct, veredicto)
    VALUES (${userId}, ${assignmentId}, ${questionId}, ${clave}, ${JSON.stringify(r.seleccion)}::jsonb, ${r.isCorrect}, ${r.veredicto})
    ON CONFLICT (user_id, assignment_id, question_id, intento_clave) DO NOTHING
    RETURNING seleccion, is_correct, veredicto
  `) as { seleccion: unknown; is_correct: boolean | null; veredicto: string | null }[]
  // Si no devolvió nada, otro pedido ganó: vale lo que ese dejó.
  if (insertada[0]) return { seleccion: insertada[0].seleccion, isCorrect: insertada[0].is_correct, veredicto: insertada[0].veredicto }
  return (await leerRevelada(userId, assignmentId, questionId, clave)) ?? r
}

/** Todas las fijadas de un intento, por pregunta. */
export async function reveladasDelIntento(userId: string, assignmentId: number, clave: number): Promise<Map<string, Revelada>> {
  const filas = (await sql`
    SELECT question_id, seleccion, is_correct, veredicto FROM respuestas_reveladas
    WHERE user_id = ${userId} AND assignment_id = ${assignmentId} AND intento_clave = ${clave}
  `) as { question_id: string; seleccion: unknown; is_correct: boolean | null; veredicto: string | null }[]
  return new Map(filas.map((f) => [f.question_id, { seleccion: f.seleccion, isCorrect: f.is_correct, veredicto: f.veredicto }]))
}

// ─── BO3 · el motivo de la corrección de la IA (070) ─────────────────────────

let confirmada070 = false
let sinColumnaDesde = 0

/**
 * Si la 070 corrió (la columna `respuestas_reveladas.feedback`). Mismo criterio que `tieneLa057`: el sí se recuerda
 * para siempre, el no unos 5 minutos, y una consulta que falla cuenta como «no» sin dar 500.
 */
export async function tieneLa070(ahora: number = Date.now()): Promise<boolean> {
  if (confirmada070) return true
  if (sinColumnaDesde && ahora - sinColumnaDesde < RECORDAR_EL_NO_MS) return false
  try {
    const filas = (await sql`
      SELECT 1 AS ok FROM information_schema.columns
      WHERE table_name = 'respuestas_reveladas' AND column_name = 'feedback' LIMIT 1
    `) as unknown[]
    confirmada070 = filas.length > 0
    sinColumnaDesde = confirmada070 ? 0 : ahora
    return confirmada070
  } catch (error) {
    avisarFalloDeValvula('tieneLa070', error)
    return false
  }
}

/** Para los tests: olvidar lo confirmado de la 070. */
export function olvidarLa070(): void {
  confirmada070 = false
  sinColumnaDesde = 0
}

/** Deja el motivo junto a la selección fijada. Sin la 070, o si algo falla, no hace nada: el motivo es un extra. */
export async function guardarFeedback(userId: string, assignmentId: number, questionId: string, clave: number, feedback: string): Promise<void> {
  if (!feedback.trim() || !(await tieneLa070())) return
  try {
    await sql`
      UPDATE respuestas_reveladas SET feedback = ${feedback.slice(0, LARGO_MOTIVO)}
      WHERE user_id = ${userId} AND assignment_id = ${assignmentId} AND question_id = ${questionId} AND intento_clave = ${clave}
        AND feedback IS NULL
    `
  } catch (error) {
    // Una falla acá no puede tirar la corrección del alumno (LS318: pero el feedback queda sin guardar; se avisa).
    captureRouteFailure(error, { endpoint: 'lib/respuestas-reveladas-server', operation: 'guardar_feedback' })
  }
}

/** Los motivos de un intento, por pregunta. Vacío sin la 070. */
export async function feedbacksDelIntento(userId: string, assignmentId: number, clave: number): Promise<Map<string, string>> {
  if (!(await tieneLa070())) return new Map()
  try {
    const filas = (await sql`
      SELECT question_id, feedback FROM respuestas_reveladas
      WHERE user_id = ${userId} AND assignment_id = ${assignmentId} AND intento_clave = ${clave} AND feedback IS NOT NULL
    `) as { question_id: string; feedback: string }[]
    return new Map(filas.map((f) => [f.question_id, f.feedback]))
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/respuestas-reveladas-server', operation: 'leer_feedbacks' }) // LS318
    return new Map()
  }
}
