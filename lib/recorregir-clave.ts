/**
 * EQE2.3 · La docente corrigió una respuesta correcta que estaba mal en una tarea ya rendida: se vuelven a corregir las
 * respuestas guardadas de esa pregunta. Pura: recibe las filas y la pregunta nueva, y dice cómo queda cada una.
 *
 * Solo se vuelve a corregir si es LA MISMA pregunta (tipo, enunciado y opciones): si también cambió lo que se leía, lo que
 * eligió cada alumno ya no responde a esta pregunta. Se compara contra lo que quedó guardado en la fila, no contra el
 * cuestionario: la fila tiene lo que ese alumno vio.
 */
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import { derechas, iguales, lista, mismos, texto } from '@/lib/clave-cambiada'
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

const comoPayload = (v: unknown): Payload => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Payload) : {})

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
 * respuesta aceptada. Si estaba bien solo porque coincidía con una aceptada que ella sacó, vuelve a esperar su corrección
 * (las que la IA dio por buenas antes de la 070 no tienen `correccionIa`: por eso se mira contra las aceptadas de antes).
 */
function recorregirCorta(f: FilaPorRecorregir, q: Extract<Question, { type: 'short_answer' }>): FilaRecorregida | null {
  const p = comoPayload(f.answer_payload)
  if (typeof p.selectedText !== 'string') return null
  const base: Payload = { ...p, acceptedAnswers: q.acceptedAnswers }
  const queda = (isCorrect: boolean | null, payload: Payload): FilaRecorregida => ({ isCorrect, correctAnswer: null, payload, explicacion: q.explanation || '' })
  if (leerMarcaDelDocente(p)) return queda(f.is_correct, base)

  const local = corregirCortaLocal(q, p.selectedText)
  const { gradingStatus: _estado, gradingReason: _motivo, correccionIa: _ia, puntaje: _puntaje, ...limpia } = base
  if (local.resuelta && local.isCorrect === true) return queda(true, limpia)
  const deLaIa = leerCorreccionIa(p) !== null
  const antes = corregirCortaLocal({ ...q, acceptedAnswers: lista(p.acceptedAnswers) }, p.selectedText)
  const bienPorLaLista = f.is_correct === true && !deLaIa && antes.resuelta && antes.isCorrect === true
  if (local.resuelta && bienPorLaLista) return queda(false, limpia)
  if (bienPorLaLista) return queda(null, { ...limpia, gradingStatus: 'ungraded', gradingReason: 'clave_corregida' })
  return queda(f.is_correct, base)
}

/** La fila responde a otra versión de la pregunta, o no se puede leer qué eligió: queda como estaba. */
export const OTRA_VERSION = 'otra-version'

/** Cómo queda la fila con la pregunta nueva; `null` si no hay nada que cambiar. */
export function recorregirFila(f: FilaPorRecorregir, q: Question): FilaRecorregida | null | typeof OTRA_VERSION {
  const p = comoPayload(f.answer_payload)
  const guardado = f.question_type || 'multiple_choice'
  // Sin la 042, un tipo como en Moodle quedó guardado como corta: el de verdad está en el payload.
  const tipo = guardado === 'short_answer' && esTipoMoodle(p.tipo) ? p.tipo : guardado
  if (tipo !== q.type || q.type === 'essay' || texto(f.question_text) !== texto(q.question)) return OTRA_VERSION

  let nueva: FilaRecorregida | null
  if (q.type === 'short_answer') {
    nueva = recorregirCorta(f, q)
  } else {
    // Sin calificar y no es corta: un navegador viejo no pudo decir qué eligió.
    if (f.is_correct === null) return OTRA_VERSION
    const seleccion = seleccionGuardada(f, q)
    if (!seleccion) return OTRA_VERSION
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
  if (!nueva) return OTRA_VERSION
  // EQE3 · Cambió si está bien o mal, o cuánto suma: el alumno lee por qué se movió su nota.
  if (nueva.isCorrect !== f.is_correct || nueva.payload?.puntaje !== p.puntaje) nueva = { ...nueva, payload: { ...nueva.payload, claveCorregida: true } }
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
