/**
 * AP3 · «Guardar en mi banco»: la parte pura.
 *
 * Una pregunta guardada es una COPIA (tabla `banco_guardadas`, migración 061).
 * Editarla cambia sólo esa copia: nada de acá toca `teacher_quizzes`, y las
 * funciones no mutan lo que reciben. Cuando una tarea toma una pregunta del
 * banco (`copiaParaTarea`) se lleva su propia copia profunda.
 */
import { quizSchema } from '@/lib/quiz-generation'
import { sinControles, tieneControles } from '@/lib/texto-de-campo'

/** Tope del JSON de una pregunta: una consigna larga con su gráfico entra de sobra. */
export const MAX_BYTES_PREGUNTA = 20_000
export const MAX_GUARDADAS = 1000
export const MAX_OPCIONES = 8
export const MAX_TEXTO = 2000

/** Los textos de la pregunta sin caracteres de control, a cualquier profundidad (salto de línea y tabulación se conservan). */
function sinControlesEnTodo(valor: unknown): unknown {
  if (typeof valor === 'string') return sinControles(valor, true)
  if (Array.isArray(valor)) return valor.map(sinControlesEnTodo)
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, sinControlesEnTodo(v)]))
  return valor
}

/** Valida con el esquema que ya usa la app para las preguntas. null si no sirve. */
export function validarPregunta(cruda: unknown): Record<string, unknown> | null {
  if (!cruda || typeof cruda !== 'object' || Array.isArray(cruda)) return null
  if (JSON.stringify(cruda).length > MAX_BYTES_PREGUNTA) return null
  // LS404: lo que se guarda en el banco no lleva caracteres de control (se sacan, no se rechaza la pregunta: puede venir de la IA o de un archivo).
  const r = quizSchema.safeParse({ questions: [sinControlesEnTodo(cruda)] })
  if (!r.success) return null
  const { id: _id, ...q } = r.data.questions[0] as Record<string, unknown>
  void _id
  if (typeof q.question !== 'string' || q.question.trim() === '') return null
  // `quizSchema` rellena «Unknown Topic» / «unknown» cuando falta el tema: acá es un tema vacío.
  if (typeof q.topicName === 'string' && q.topicName.trim().toLowerCase() === 'unknown topic') q.topicName = ''
  if (typeof q.topic === 'string' && q.topic.trim().toLowerCase() === 'unknown') q.topic = ''
  return q
}

export interface CambiosDeLaGuardada {
  enunciado?: string
  explicacion?: string
  opciones?: string[]
  /** índice (opción única, palabra faltante), índices (varias correctas), booleano, número o respuestas aceptadas. */
  correcta?: number | number[] | boolean | string[]
}

const TIPOS_CON_OPCIONES = ['multiple_choice', 'multiple_response', 'missing_word']

/**
 * La pregunta editada: devuelve una copia nueva (la original no cambia) o null
 * si el resultado no es una pregunta válida (por ejemplo, una correcta que no existe).
 */
export function aplicarEdicion(original: Record<string, unknown>, cambios: CambiosDeLaGuardada): Record<string, unknown> | null {
  const q: Record<string, unknown> = structuredClone(original)
  const tipo = String(q.type)
  if (cambios.enunciado !== undefined) {
    if (typeof cambios.enunciado !== 'string' || cambios.enunciado.trim() === '' || cambios.enunciado.length > MAX_TEXTO || tieneControles(cambios.enunciado, true)) return null
    q.question = cambios.enunciado.trim()
  }
  if (cambios.explicacion !== undefined) {
    if (typeof cambios.explicacion !== 'string' || cambios.explicacion.length > MAX_TEXTO || tieneControles(cambios.explicacion, true)) return null
    q.explanation = cambios.explicacion.trim()
  }
  if (cambios.opciones !== undefined) {
    if (!TIPOS_CON_OPCIONES.includes(tipo)) return null
    const o = cambios.opciones
    if (!Array.isArray(o) || o.length < 2 || o.length > MAX_OPCIONES || o.some((x) => typeof x !== 'string' || x.trim() === '' || x.length > 500 || tieneControles(x))) return null
    q.options = o.map((x) => x.trim())
  }
  if (cambios.correcta !== undefined) {
    const c = cambios.correcta
    const cantidad = Array.isArray(q.options) ? q.options.length : 0
    if (tipo === 'multiple_choice' || tipo === 'missing_word') {
      if (typeof c !== 'number' || !Number.isInteger(c) || c < 0 || c >= cantidad) return null
      q.correctAnswer = c
    } else if (tipo === 'multiple_response') {
      if (!Array.isArray(c) || c.length === 0 || c.some((i) => typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= cantidad) || new Set<unknown>(c).size !== c.length) return null
      q.correctAnswers = [...(c as number[])].sort((a, b) => a - b)
    } else if (tipo === 'true_false') {
      if (typeof c !== 'boolean') return null
      q.correctAnswer = c
    } else if (tipo === 'numeric') {
      if (typeof c !== 'number' || !Number.isFinite(c)) return null
      // La fracción (si había) mandaba sobre el número: se saca sólo si el número cambió.
      if (q.correctAnswer !== c) delete q.fraccion
      q.correctAnswer = c
    } else if (tipo === 'short_answer') {
      if (!Array.isArray(c) || c.length === 0 || c.length > 5 || c.some((x) => typeof x !== 'string' || x.trim() === '' || tieneControles(x.trim()))) return null
      q.acceptedAnswers = (c as string[]).map((x) => x.trim())
    } else return null
  }
  // Las opciones nuevas no pueden dejar la correcta fuera de rango.
  if (tipo === 'multiple_choice' || tipo === 'missing_word') {
    if (!Array.isArray(q.options) || Number(q.correctAnswer) >= q.options.length) return null
  }
  if (tipo === 'multiple_response' && Array.isArray(q.options) && (q.correctAnswers as number[]).some((i) => i >= (q.options as unknown[]).length)) return null
  return validarPregunta(q)
}

// LS87: vive en su propio archivo para que el cliente (subject-content) la use sin traer `quiz-generation` (IA, base de datos).
export { copiaParaTarea } from '@/lib/banco-copia'
