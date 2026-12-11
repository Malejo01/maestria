import { aprueba, scoreOutOfTen } from '@/lib/answer-grading'

/**
 * BO3 · La docente revisa una respuesta corta que corrigió la IA (o que quedó sin corregir) y la cambia.
 * Parte pura: la valoración, el payload de `quiz_answers.answer_payload` y la cuenta del intento. Sin base de datos.
 *
 *  - Bien / Mal / Parcial. Parcial cuenta como acierto (`is_correct = true`): es lo que ya pasa hoy cuando la IA
 *    corrige «Parcial» (`isCorrect` casi siempre `true`). No fracciona la nota; en pantalla se ve «Parcial».
 *  - La marca de la docente va en `answer_payload.corregidaPorDocente`; lo que dijo la IA, en `answer_payload.correccionIa`.
 *  - El intento se recalcula con la MISMA cuenta que `save-result`: lo sin responder cuenta como error y lo sin
 *    calificar sale del denominador.
 */

export type Valoracion = 'bien' | 'mal' | 'parcial'
const VALORACIONES: readonly Valoracion[] = ['bien', 'mal', 'parcial']

export const LARGO_NOTA = 300
export const LARGO_MOTIVO = 600

export function esValoracion(v: unknown): v is Valoracion {
  return typeof v === 'string' && (VALORACIONES as readonly string[]).includes(v)
}

/** Parcial cuenta como acierto. */
export function valeComoAcierto(v: Valoracion): boolean {
  return v !== 'mal'
}

// Controles C0 (salvo salto de línea y tabulación) y DEL.
const CONTROLES = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

function limpiarTexto(x: unknown, largo: number): string | null {
  if (typeof x !== 'string') return null
  const t = x.replace(CONTROLES, '').trim().slice(0, largo).trim()
  return t.length > 0 ? t : null
}

/** La nota opcional para el alumno: sin controles, recortada; `null` si queda vacía. */
export const limpiarNota = (x: unknown): string | null => limpiarTexto(x, LARGO_NOTA)

type Payload = Record<string, unknown>
const comoPayload = (p: unknown): Payload => (p && typeof p === 'object' && !Array.isArray(p) ? { ...(p as Payload) } : {})

export interface MarcaDelDocente {
  valoracion: Valoracion
  nota: string | null
  el: string
}

export interface CorreccionIa {
  isCorrect: boolean
  /** El motivo que vio el alumno; `null` si no quedó guardado (respuestas anteriores a la 070). */
  feedback: string | null
}

/** El payload después de revisarla: conserva todo, pone la marca y, si estaba sin calificar, deja de estarlo. */
export function payloadRevisado(payload: unknown, valoracion: Valoracion, nota: string | null, ahora: Date): Payload {
  const base = comoPayload(payload)
  delete base.gradingStatus
  delete base.gradingReason
  const marca: MarcaDelDocente = { valoracion, nota: limpiarNota(nota), el: ahora.toISOString() }
  return { ...base, corregidaPorDocente: marca }
}

/** Lo que corrigió la IA, para guardar junto a la respuesta (save-result). */
export function payloadConCorreccionIa(payload: unknown, isCorrect: boolean, feedback: unknown): Payload {
  return { ...comoPayload(payload), correccionIa: { isCorrect, feedback: limpiarTexto(feedback, LARGO_MOTIVO) } satisfies CorreccionIa }
}

export function leerMarcaDelDocente(payload: unknown): MarcaDelDocente | null {
  const m = comoPayload(payload).corregidaPorDocente as Partial<MarcaDelDocente> | undefined
  if (!m || typeof m !== 'object' || !esValoracion(m.valoracion)) return null
  return { valoracion: m.valoracion, nota: typeof m.nota === 'string' ? m.nota : null, el: typeof m.el === 'string' ? m.el : '' }
}

export function leerCorreccionIa(payload: unknown): CorreccionIa | null {
  const c = comoPayload(payload).correccionIa as Partial<CorreccionIa> | undefined
  if (!c || typeof c !== 'object' || typeof c.isCorrect !== 'boolean') return null
  return { isCorrect: c.isCorrect, feedback: typeof c.feedback === 'string' ? c.feedback : null }
}

export type EstadoDeLaCorta = 'revisada' | 'ia' | 'sin-calificar' | 'sola'

/**
 * En qué estado está una corta de una tarea:
 *  - `revisada`: la docente ya la valoró (se puede cambiar);
 *  - `ia`: la corrigió la IA (con la marca nueva) o es una anterior que quedó incorrecta (se ofrece para revisar);
 *  - `sin-calificar`: la IA no pudo corregirla;
 *  - `sola`: una correcta sin marca de IA: la resolvió la corrección local, no hay nada que revisar.
 */
export function estadoDeLaCorta(payload: unknown, isCorrect: boolean | null): EstadoDeLaCorta {
  if (leerMarcaDelDocente(payload)) return 'revisada'
  if (isCorrect === null) return 'sin-calificar'
  if (comoPayload(payload).gradingStatus === 'ungraded') return 'sin-calificar'
  if (leerCorreccionIa(payload)) return 'ia'
  return isCorrect ? 'sola' : 'ia'
}

/** ¿Va a la lista «para revisar»? Lo que corrigió la IA (con o sin motivo) y lo que quedó sin calificar. */
export function corregidaPorLaIa(payload: unknown, isCorrect: boolean | null): boolean {
  const e = estadoDeLaCorta(payload, isCorrect)
  return e === 'ia' || e === 'sin-calificar'
}

export interface CuentaDelIntento {
  correctas: number
  incorrectas: number
  sinCalificar: number
  nota: number
  aprobado: boolean
}

/**
 * La cuenta del intento después de revisar. `total` son las preguntas de la tarea; `correctas` y `sinCalificar` salen
 * de las respuestas guardadas (`is_correct` verdadero y nulo). Lo que falta (sin responder) es error, igual que en save-result.
 */
export function recalcularIntentoRevisado(c: { total: number; correctas: number; sinCalificar: number }): CuentaDelIntento {
  const sin = Math.max(0, Math.min(c.sinCalificar, c.total))
  const correctas = Math.max(0, Math.min(c.correctas, c.total - sin))
  const incorrectas = Math.max(0, c.total - correctas - sin)
  const nota = scoreOutOfTen({ correct: correctas, incorrect: incorrectas, ungraded: sin, graded: c.total - sin }) ?? 0
  return { correctas, incorrectas, sinCalificar: sin, nota, aprobado: aprueba(nota) }
}

/**
 * ¿Espera la mirada de la docente? Lo que la IA dio por malo y lo que no pudo corregir, sin revisar. Lo que la IA dio por
 * bueno se puede cambiar, pero no avisa. Es la misma regla que el conteo de «Hoy» (`contarCortasParaRevisar`).
 */
export function esperaRevision(c: { estado: EstadoDeLaCorta; correcta: boolean | null }): boolean {
  return c.estado === 'sin-calificar' || (c.estado === 'ia' && c.correcta === false)
}

/** Con qué viene marcada la corrección: lo que ya valoró la docente, o lo que dijo la IA; nada si no corrigió. */
export function valoracionInicial(c: { marca: { valoracion: Valoracion } | null; correcta: boolean | null }): Valoracion | null {
  if (c.marca) return c.marca.valoracion
  if (c.correcta === null) return null
  return c.correcta ? 'bien' : 'mal'
}
