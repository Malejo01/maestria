/**
 * EQE2.3 · La docente corrigió una respuesta correcta que estaba mal en una tarea ya rendida: se vuelven a corregir las
 * respuestas guardadas de esa pregunta. Pura: recibe las filas y la pregunta nueva, y dice cómo queda cada una.
 *
 * Solo se vuelve a corregir si es LA MISMA pregunta (tipo, enunciado y opciones): si también cambió lo que se leía, lo que
 * eligió cada alumno ya no responde a esta pregunta. Se compara contra lo que quedó guardado en la fila, no contra el
 * cuestionario: la fila tiene lo que ese alumno vio.
 */
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import { clave } from '@/lib/clave-cambiada'
import { construirRespuesta } from '@/lib/construir-respuesta'
import { corregirCortaLocal, corregirDeterminista } from '@/lib/corregir-servidor'
import { leerCorreccionIa, leerMarcaDelDocente } from '@/lib/cortas-revisadas'
import { stableStringify } from '@/lib/stable-json'
import { esTipoMoodle, payloadDeRespuesta } from '@/lib/tipos-moodle'
import type { Question } from '@/lib/types'

type Payload = Record<string, unknown>

/** Una fila de `quiz_answers`, con lo que hace falta para volver a corregirla. */
export interface FilaPorRecorregir {
  question_text: string | null
  question_type: string | null
  options: unknown
  selected_answer: number | null
  correct_answer: number | null
  answer_payload: unknown
  is_correct: boolean | null
  explanation: string | null
}

export interface FilaRecorregida {
  isCorrect: boolean | null
  correctAnswer: number | null
  payload: Payload | null
  explicacion: string
}

const texto = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim()
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(texto) : [])
const iguales = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i])
const mismos = (a: readonly string[], b: readonly string[]) => iguales([...a].sort(), [...b].sort())
const comoPayload = (v: unknown): Payload => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Payload) : {})

/** ¿Lo que se leía es lo mismo? Lo que cambia en `clave()` queda afuera a propósito. */
export function mismaPregunta(a: Question, b: Question): boolean {
  if (a.type !== b.type || texto(a.question) !== texto(b.question)) return false
  switch (a.type) {
    case 'multiple_choice':
    case 'multiple_response':
      return b.type === a.type && iguales(lista(a.options), lista(b.options))
    case 'missing_word':
      return b.type === a.type && texto(a.text) === texto(b.text) && iguales(lista(a.options), lista(b.options))
    case 'gapselect':
    case 'ddwtos':
      return b.type === a.type && texto(a.text) === texto(b.text) && mismos(lista(a.choices), lista(b.choices))
    case 'ordering':
      return b.type === a.type && mismos(lista(a.items), lista(b.items))
    case 'matching':
      return (
        b.type === a.type &&
        iguales(a.pairs.map((p) => texto(p.left)), b.pairs.map((p) => texto(p.left))) &&
        mismos(derechas(a), derechas(b))
      )
    case 'essay':
      return false
    default:
      return true
  }
}

const derechas = (q: Extract<Question, { type: 'matching' }>) => [...new Set([...q.pairs.map((p) => texto(p.right)), ...lista(q.distractors)])]

/** Sin una correcta usable no se vuelve a corregir nada: quedarían todos mal. */
function tieneClave(q: Question): boolean {
  const enRango = (i: number, n: number) => Number.isInteger(i) && i >= 0 && i < n
  switch (q.type) {
    case 'multiple_choice':
    case 'missing_word':
      return enRango(q.correctAnswer, q.options.length)
    case 'multiple_response':
      return q.correctAnswers.length > 0 && q.correctAnswers.every((i) => enRango(i, q.options.length))
    case 'true_false':
      return typeof q.correctAnswer === 'boolean'
    case 'numeric':
    case 'calculated':
      return Number.isFinite(q.correctAnswer)
    case 'short_answer':
      return q.acceptedAnswers.some((a) => texto(a) !== '')
    default:
      return true
  }
}

export interface ClavesCambiadas {
  /** Las que se pueden volver a corregir: la pregunta nueva, por id. */
  recorregibles: Map<string, Question>
  /** Cuántas cambiaron la respuesta correcta y además el enunciado, las opciones o el tipo: sus notas no se tocan. */
  distintas: number
}

/** Qué preguntas cambiaron de respuesta correcta al guardar (las nuevas y las quitadas no cuentan). */
export function clavesCambiadas(antes: readonly Question[], despues: readonly Question[]): ClavesCambiadas {
  const guardadas = new Map(antes.map((q) => [String(q.id), q]))
  const recorregibles = new Map<string, Question>()
  let distintas = 0
  for (const nueva of despues) {
    const vieja = guardadas.get(String(nueva?.id))
    if (!vieja || nueva.type === 'essay') continue
    try {
      if (clave(vieja) === clave(nueva)) continue
      if (mismaPregunta(vieja, nueva) && tieneClave(nueva)) recorregibles.set(String(nueva.id), nueva)
      else distintas += 1
    } catch {
      // Una pregunta mal armada se guarda como hasta ahora; sus notas no se tocan.
    }
  }
  return { recorregibles, distintas }
}

/** Los lugares elegidos en una lista vieja, llevados a la nueva por su texto (con repetidos, cada uno se usa una vez). */
function reubicar(elegidos: unknown, vieja: readonly string[], nueva: readonly string[]): (number | null)[] | null {
  if (!Array.isArray(elegidos) || !mismos(vieja, nueva)) return null
  const usados = new Set<number>()
  const salida: (number | null)[] = []
  for (const e of elegidos) {
    if (e === null) {
      salida.push(null)
      continue
    }
    const buscado = typeof e === 'number' ? vieja[e] : undefined
    if (buscado === undefined) return null
    let lugar = nueva.findIndex((x, i) => x === buscado && !usados.has(i))
    if (lugar < 0) lugar = nueva.indexOf(buscado)
    usados.add(lugar)
    salida.push(lugar)
  }
  return salida
}

const numeroONull = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** Lo que eligió, sobre la pregunta nueva; `null` si la fila es de otra pregunta o no se puede leer. */
function seleccionGuardada(f: FilaPorRecorregir, q: Question): AnswerSelection | null {
  const p = comoPayload(f.answer_payload)
  const conTexto = typeof p.selectedText === 'string' && p.selectedText ? { texto: p.selectedText } : {}
  switch (q.type) {
    case 'multiple_choice':
      if (!iguales(lista(f.options), lista(q.options)) || f.selected_answer === null) return null
      return { type: 'multiple_choice', value: Number(f.selected_answer) }
    case 'true_false':
      return typeof p.selectedAnswer === 'boolean' ? { type: 'true_false', value: p.selectedAnswer } : null
    case 'numeric': {
      const value = numeroONull(p.selectedValue)
      return value === null ? null : { type: 'numeric', value, ...conTexto }
    }
    case 'calculated': {
      const value = numeroONull(p.selectedValue)
      return value === null ? null : { type: 'calculated', value, ...conTexto }
    }
    case 'multiple_response':
      if (!iguales(lista(p.options), lista(q.options)) || !Array.isArray(p.selectedAnswers)) return null
      return { type: 'multiple_response', value: p.selectedAnswers as number[] }
    case 'missing_word': {
      const value = numeroONull(p.selectedAnswer)
      if (value === null || texto(p.text) !== texto(q.text) || !iguales(lista(p.options), lista(q.options))) return null
      return { type: 'missing_word', value }
    }
    case 'matching': {
      const pares = Array.isArray(p.pairs) ? (p.pairs as { left?: unknown }[]) : []
      const elegidas = Array.isArray(p.selectedRights) ? (p.selectedRights as (string | null)[]) : []
      const ofrecidas = new Set(derechas(q))
      if (!iguales(pares.map((x) => texto(x?.left)), q.pairs.map((x) => texto(x.left))) || elegidas.length !== q.pairs.length) return null
      return elegidas.every((e) => e === null || ofrecidas.has(texto(e))) ? { type: 'matching', value: elegidas } : null
    }
    case 'ordering': {
      const orden = reubicar(p.selectedOrder, lista(p.items), lista(q.items))
      return orden && orden.every((x): x is number => x !== null) ? { type: 'ordering', value: orden } : null
    }
    case 'gapselect':
    case 'ddwtos': {
      if (texto(p.text) !== texto(q.text)) return null
      const elegidas = reubicar(p.selectedChoices, lista(p.choices), lista(q.choices))
      return elegidas ? { type: q.type, value: elegidas } : null
    }
    default:
      return null
  }
}

/**
 * Una corta. Lo que valoró la docente no se toca, y lo que corrigió la IA tampoco, salvo que ahora coincida con una
 * respuesta aceptada. Si estaba bien solo porque coincidía con una aceptada que ella sacó, vuelve a esperar su corrección.
 */
function recorregirCorta(f: FilaPorRecorregir, q: Extract<Question, { type: 'short_answer' }>): FilaRecorregida | null {
  const p = comoPayload(f.answer_payload)
  if (typeof p.selectedText !== 'string') return null
  const base: Payload = { ...p, acceptedAnswers: q.acceptedAnswers }
  const queda = (isCorrect: boolean | null, payload: Payload): FilaRecorregida => ({ isCorrect, correctAnswer: null, payload, explicacion: q.explanation || '' })
  if (leerMarcaDelDocente(p)) return queda(f.is_correct, base)

  const local = corregirCortaLocal(q, p.selectedText)
  const { gradingStatus: _estado, gradingReason: _motivo, correccionIa: _ia, puntaje: _puntaje, ...limpia } = base
  if (local.resuelta) return queda(local.isCorrect === true, limpia)
  if (f.is_correct === true && !leerCorreccionIa(p)) return queda(null, { ...limpia, gradingStatus: 'ungraded', gradingReason: 'clave_corregida' })
  return queda(f.is_correct, base)
}

/** Cómo queda la fila con la pregunta nueva; `null` si no hay nada que cambiar o si la fila es de otra pregunta. */
export function recorregirFila(f: FilaPorRecorregir, q: Question): FilaRecorregida | null {
  const p = comoPayload(f.answer_payload)
  const guardado = f.question_type || 'multiple_choice'
  // Sin la 042, un tipo como en Moodle quedó guardado como corta: el de verdad está en el payload.
  const tipo = guardado === 'short_answer' && esTipoMoodle(p.tipo) ? p.tipo : guardado
  if (tipo !== q.type || q.type === 'essay' || texto(f.question_text) !== texto(q.question)) return null

  let nueva: FilaRecorregida | null
  if (q.type === 'short_answer') {
    nueva = recorregirCorta(f, q)
  } else {
    // Sin calificar y no es corta: un navegador viejo no pudo decir qué eligió.
    if (f.is_correct === null) return null
    const seleccion = seleccionGuardada(f, q)
    if (!seleccion) return null
    const isCorrect = corregirDeterminista(q, seleccion)
    if (isCorrect === null) return null
    const respuesta = construirRespuesta(q, seleccion, isCorrect)
    nueva = {
      isCorrect,
      correctAnswer: q.type === 'multiple_choice' ? q.correctAnswer : null,
      payload:
        q.type === 'multiple_choice'
          ? Object.keys(p).length > 0 ? p : null
          : q.type === 'true_false'
            ? { ...p, correctAnswer: q.correctAnswer }
            : q.type === 'numeric'
              ? payloadNumerico(p, q)
              : { ...p, ...payloadDeRespuesta(respuesta) },
      explicacion: q.explanation || '',
    }
  }
  if (!nueva) return null
  const igual =
    nueva.isCorrect === f.is_correct &&
    (q.type !== 'multiple_choice' || nueva.correctAnswer === f.correct_answer) &&
    nueva.explicacion === (f.explanation ?? '') &&
    stableStringify(nueva.payload ?? {}) === stableStringify(p)
  return igual ? null : nueva
}

/** Las mismas claves que escribe `save-result` en una numérica. */
function payloadNumerico(p: Payload, q: Extract<Question, { type: 'numeric' }>): Payload {
  const { fraccion: _f, exigeIrreducible: _e, forma: _o, ...resto } = p
  return {
    ...resto,
    correctAnswer: q.correctAnswer,
    tolerance: q.tolerance ?? null,
    ...(q.fraccion ? { fraccion: q.fraccion, exigeIrreducible: q.exigeIrreducible === true } : {}),
    ...(q.forma === 'factorizacion' ? { forma: 'factorizacion' } : {}),
  }
}

/** Lo que se le cuenta a la docente después de guardar. */
export interface ResumenDelRecalculo {
  /** Intentos cuya nota cambió. */
  notas: number
  subieron: number
  bajaron: number
  /** Cortas que volvieron a esperar su corrección. */
  porCorregir: number
  /** Preguntas en las que también cambió lo que se leía: sus notas quedaron como estaban. */
  distintas: number
}
