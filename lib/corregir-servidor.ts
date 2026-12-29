/**
 * AL0 · La corrección de una tarea en el servidor. Pura (sin base ni red).
 *
 * El navegador manda lo que eligió el alumno (`AnswerSelection`, sobre la
 * pregunta que se le mostró, con los elementos barajados), y acá se corrige
 * contra la pregunta que está en la base. Nada de lo que diga el cliente sobre
 * la respuesta correcta o sobre si acertó se usa.
 */
import type { Answer, Question } from '@/lib/types'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import { corregirCalculada } from '@/lib/calculada'
import { cantidadDeHuecos, corregirEmparejamiento, corregirHuecos, corregirOrden, corregirVariasCorrectas } from '@/lib/tipos-moodle'
import { isCorrectMultipleChoice, isCorrectNumeric, isCorrectTrueFalse, aprueba, scoreOutOfTen, tallyAnswers, PUNTAJE_PARCIAL } from '@/lib/answer-grading'
import { esTokenParcial, type Veredicto } from '@/lib/veredicto-corta'
import { gradeShortAnswerLocally, type ViaLocal } from '@/lib/short-answer-autograde'
import { LARGO_MAXIMO_RESPUESTA_CORTA } from '@/lib/datos-del-pedido'
import { construirRespuesta } from '@/lib/construir-respuesta'
import { preguntaParaElAlumno } from '@/lib/pregunta-alumno'
import { idsSinContar } from '@/lib/no-contar'
import { seleccionAlEspacioCompleto } from '@/lib/seleccion-alumno'

/** Lo más largo que se acepta de una respuesta escrita (el ensayo es el más largo). */
const LARGO_MAXIMO = 6000

const esEntero = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const esNumeroONull = (v: unknown) => v === null || (typeof v === 'number' && !Number.isNaN(v))

/**
 * ¿La selección tiene la forma que corresponde a la pregunta? Lo que viene del
 * navegador no es de fiar: un cuerpo mal armado se rechaza en vez de corregirse.
 */
export function seleccionValida(q: Question, s: unknown): s is AnswerSelection {
  if (!s || typeof s !== 'object') return false
  const sel = s as { type?: unknown; value?: unknown; texto?: unknown }
  const valor = sel.value
  if (sel.texto !== undefined && (typeof sel.texto !== 'string' || sel.texto.length > 200)) return false
  switch (q.type) {
    case 'multiple_choice':
    case 'missing_word':
      return sel.type === q.type && (valor === null || (esEntero(valor) && valor >= 0 && valor < q.options.length))
    case 'true_false':
      return sel.type === 'true_false' && (valor === null || typeof valor === 'boolean')
    case 'numeric':
    case 'calculated':
      return sel.type === q.type && esNumeroONull(valor)
    case 'short_answer':
    case 'essay':
      return sel.type === q.type && typeof valor === 'string' && valor.length <= (q.type === 'short_answer' ? LARGO_MAXIMO_RESPUESTA_CORTA : LARGO_MAXIMO)
    case 'multiple_response':
      return sel.type === 'multiple_response' && Array.isArray(valor) && valor.length <= q.options.length && valor.every((i) => esEntero(i) && i >= 0 && i < q.options.length)
    case 'matching':
      return (
        sel.type === 'matching' &&
        Array.isArray(valor) &&
        valor.length === q.pairs.length &&
        valor.every((v) => v === null || (typeof v === 'string' && v.length <= 500))
      )
    case 'ordering':
      return (
        sel.type === 'ordering' &&
        Array.isArray(valor) &&
        valor.length === q.items.length &&
        valor.every((i) => esEntero(i) && i >= 0 && i < q.items.length) &&
        new Set(valor).size === valor.length
      )
    case 'gapselect':
    case 'ddwtos':
      return (
        (sel.type === 'gapselect' || sel.type === 'ddwtos') &&
        Array.isArray(valor) &&
        valor.length === cantidadDeHuecos(q.text) &&
        valor.every((i) => i === null || (esEntero(i) && i >= 0 && i < q.choices.length))
      )
    default:
      return false
  }
}

/**
 * ¿Es una respuesta de verdad? Un valor vacío (`null`, un hueco sin llenar, un
 * texto en blanco) es una forma válida pero no responde: /corregir lo rechaza,
 * porque corregir «sin respuesta» sólo serviría para ver la clave.
 */
export function seleccionRespondida(s: AnswerSelection): boolean {
  switch (s.type) {
    case 'multiple_choice':
    case 'true_false':
    case 'numeric':
    case 'missing_word':
    case 'calculated':
      return s.value !== null
    case 'short_answer':
    case 'essay':
      return s.value.trim().length > 0
    case 'multiple_response':
      return s.value.length > 0
    case 'matching':
    case 'gapselect':
    case 'ddwtos':
      return s.value.length > 0 && s.value.every((v) => v !== null)
    case 'ordering':
      return true
  }
}

/** La selección (sobre la pregunta del alumno) llevada al orden de la pregunta completa. */
export function seleccionCompleta(q: Question, s: AnswerSelection): AnswerSelection {
  return seleccionAlEspacioCompleto(preguntaParaElAlumno(q), q, s)
}

/**
 * Corrige lo que puede corregirse en el proceso: `true`/`false`. `null` es «acá
 * no se corrige»: la respuesta corta (la IA) y el ensayo (el docente).
 * `seleccion` ya tiene que haber pasado por `seleccionValida` y por
 * `seleccionCompleta`.
 */
export function corregirDeterminista(q: Question, s: AnswerSelection): boolean | null {
  switch (q.type) {
    case 'multiple_choice':
      return s.type === 'multiple_choice' && s.value !== null && isCorrectMultipleChoice(q, s.value)
    case 'true_false':
      return s.type === 'true_false' && s.value !== null && isCorrectTrueFalse(q, s.value)
    case 'numeric':
      // L3 (factorización) y K2 (fracciones) los resuelve `corregirNumerica` por dentro.
      return s.type === 'numeric' && s.value !== null && isCorrectNumeric(q, s.value, s.texto)
    case 'multiple_response':
      return s.type === 'multiple_response' && s.value.length > 0 && corregirVariasCorrectas(q.correctAnswers, s.value)
    case 'matching':
      return s.type === 'matching' && !s.value.some((v) => v === null) && corregirEmparejamiento(q.pairs, s.value)
    case 'calculated':
      return s.type === 'calculated' && s.value !== null && corregirCalculada(q.correctAnswer, q.tolerance, s.value)
    case 'missing_word':
      return s.type === 'missing_word' && s.value !== null && s.value === q.correctAnswer
    case 'gapselect':
    case 'ddwtos':
      return (s.type === 'gapselect' || s.type === 'ddwtos') && !s.value.some((v) => v === null) && corregirHuecos(s.value, cantidadDeHuecos(q.text))
    case 'ordering':
      return s.type === 'ordering' && corregirOrden(s.value)
    default:
      return null
  }
}

/** La respuesta corta que se resuelve sin IA (igual que en el navegador). */
export function corregirCortaLocal(q: Question, texto: string): { resuelta: boolean; isCorrect?: boolean; via?: ViaLocal } {
  if (q.type !== 'short_answer') return { resuelta: false }
  const local = gradeShortAnswerLocally(texto, q.acceptedAnswers, q.question)
  return local.resolved ? { resuelta: true, isCorrect: local.isCorrect, via: local.via } : { resuelta: false }
}

// ─── El intento entero, para save-result ─────────────────────────────────────

/** Lo que llega del cliente por cada respuesta: la selección y, en la corta, el veredicto firmado. */
export interface RespuestaDelCliente {
  questionId?: unknown
  seleccionServidor?: unknown
  veredicto?: unknown
  [campo: string]: unknown
}

export interface IntentoRecalculado {
  answers: Answer[]
  total: number
  correctas: number
  sinCalificar: number
  nota: number
  aprobado: boolean
  /** Preguntas de la tarea sin responder: cuentan como no acertadas en la nota. */
  sinResponder: number
  /** Respuestas del cliente descartadas por ilegibles (otra pregunta o una selección que no corresponde). */
  ilegibles: number
}

/** AL0: lo que /corregir dejó fijado para una pregunta del intento (057). */
export interface Fijada {
  seleccion: unknown
  isCorrect: boolean | null
  veredicto?: string | null
}

/**
 * Recalcula un intento de una tarea con las preguntas guardadas en el servidor.
 *
 *  - Se ignora lo que el cliente diga de `isCorrect`, `score`, las cifras y la
 *    respuesta correcta; todo sale de la pregunta de la base.
 *  - `veredictoValido(respuesta, texto)`: el veredicto (o `true`/`false`) si el de la IA
 *    de ESA respuesta corta está firmado por el servidor para ese alumno, texto
 *    y tarea; `null` si no hay o no vale. Sin veredicto, una corta que la
 *    corrección local no resuelve queda sin calificar (el docente la ve igual).
 *  - Una respuesta con una pregunta que no es de la tarea se descarta; si el
 *    alumno contestó la misma dos veces, vale la última.
 *  - `fijadas`: lo que /corregir ya fijó (la primera selección de cada pregunta
 *    en este intento). Si hay una, manda sobre lo que diga el cliente.
 *  - Una pregunta sin responder cuenta como no acertada en la nota.
 */
export function recalcularIntento(
  preguntas: Question[],
  respuestas: RespuestaDelCliente[],
  veredictoValido: (respuesta: RespuestaDelCliente, texto: string) => boolean | Veredicto | null,
  fijadas: ReadonlyMap<string, Fijada> = new Map(),
  /** BO3: el motivo que dio la IA al corregir cada corta (los guardó /corregir; vacío sin la 070). */
  motivos: ReadonlyMap<string, string> = new Map(),
): IntentoRecalculado {
  const porId = new Map(preguntas.map((p) => [p.id, p]))
  const ultimaPorPregunta = new Map<string, RespuestaDelCliente>()
  let ilegibles = 0
  for (const r of respuestas) {
    if (typeof r?.questionId === 'string' && porId.has(r.questionId)) ultimaPorPregunta.set(r.questionId, r)
    else ilegibles += 1
  }

  const answers: Answer[] = []
  for (const pregunta of preguntas) {
    const r = ultimaPorPregunta.get(pregunta.id)
    if (!r) continue
    const fijada = fijadas.get(pregunta.id)
    const leida = fijada
      ? seleccionValida(pregunta, fijada.seleccion)
        ? { seleccion: fijada.seleccion as AnswerSelection, espacio: 'alumno' as const }
        : null
      : seleccionDeLaRespuesta(pregunta, r)
    if (!leida) {
      ilegibles += 1
      continue
    }
    if (leida.espacio === 'viejo-sin-orden') {
      // Un navegador de la versión anterior no puede decir en qué orden vio los
      // elementos: no se le inventa una nota. Queda sin calificar.
      answers.push(construirRespuesta(pregunta, seleccionVacia(pregunta), false, 'ungraded'))
      continue
    }
    if (!seleccionRespondida(leida.seleccion)) continue
    const completa = leida.espacio === 'alumno' ? seleccionCompleta(pregunta, leida.seleccion) : leida.seleccion

    if (pregunta.type === 'essay') {
      answers.push(construirRespuesta(pregunta, completa, false, 'ungraded'))
      continue
    }
    if (pregunta.type === 'short_answer' && completa.type === 'short_answer') {
      if (completa.value.trim().length === 0) continue
      const local = corregirCortaLocal(pregunta, completa.value)
      if (local.resuelta) {
        // CF9: resuelta no es «correcta»: repetir la pregunta se guarda como incorrecta, sin IA.
        answers.push(construirRespuesta(pregunta, completa, local.isCorrect === true))
        continue
      }
      // EQE2.1: de una fijada, lo correcto es lo guardado; el parcial, lo que diga su token guardado (lo guardó el servidor:
      // no se vuelve a verificar la firma, que cambia si un invitado se une a su cuenta).
      const leido = fijada ? (fijada.veredicto ? { correcta: fijada.isCorrect === true, parcial: esTokenParcial(fijada.veredicto) } : null) : veredictoValido(r, completa.value)
      const veredicto = fijada ? fijada.isCorrect : typeof leido === 'boolean' || leido === null ? leido : leido.correcta
      const parcial = typeof leido === 'object' && leido?.parcial === true
      if (veredicto === null) {
        answers.push(construirRespuesta(pregunta, completa, false, 'ungraded'))
      } else {
        const respuesta = { ...construirRespuesta(pregunta, completa, veredicto), ...(parcial ? { puntaje: PUNTAJE_PARCIAL } : {}) }
        // BO3: la que corrigió la IA lleva su corrección para que la docente la revise.
        answers.push(respuesta.type === 'short_answer' ? { ...respuesta, correccionIa: { isCorrect: veredicto, feedback: motivos.get(pregunta.id) ?? null, ...(parcial ? { parcial: true as const } : {}) } } : respuesta)
      }
      continue
    }
    const correcta = corregirDeterminista(pregunta, completa)
    if (correcta === null) continue
    answers.push(construirRespuesta(pregunta, completa, correcta))
  }

  // EQE5.2: las que la docente marcó «No contar» se guardan con la marca, pero no entran en ninguna cifra.
  const sinContar = new Set(idsSinContar(preguntas))
  for (const [i, a] of answers.entries()) if (sinContar.has(a.questionId)) answers[i] = { ...a, noCuenta: true }
  const queCuentan = preguntas.length - sinContar.size
  const contadas = answers.filter((a) => !a.noCuenta)
  const cuenta = tallyAnswers(contadas)
  const sinResponder = queCuentan - contadas.length
  // Lo que no se respondió es un error, no algo que salga del denominador.
  const nota = scoreOutOfTen({ ...cuenta, graded: cuenta.graded + sinResponder }) ?? 0
  return {
    answers,
    total: queCuentan,
    correctas: cuenta.correct,
    sinCalificar: cuenta.ungraded,
    nota,
    aprobado: aprueba(nota),
    sinResponder,
    ilegibles,
  }
}

/**
 * La selección del alumno dentro de una respuesta del cliente: la que mandó el
 * motor nuevo (`seleccionServidor`) o, con un navegador que todavía tenía abierta
 * la versión anterior, la que sale de los campos de la respuesta (esa versión
 * trabajaba sobre la pregunta completa). `null` si no sirve.
 */
export function seleccionDeLaRespuesta(
  q: Question,
  r: RespuestaDelCliente,
): { seleccion: AnswerSelection; espacio: 'alumno' | 'completo' | 'viejo-sin-orden' } | null {
  if (r.seleccionServidor !== undefined) {
    return seleccionValida(q, r.seleccionServidor) ? { seleccion: r.seleccionServidor, espacio: 'alumno' } : null
  }
  // Ordenamiento y huecos de la versión anterior: sus índices no se pueden leer
  // con certeza (ni `[0..n-1]` vale como «acertó»).
  if (q.type === 'ordering' || q.type === 'gapselect' || q.type === 'ddwtos') {
    return { seleccion: seleccionVacia(q), espacio: 'viejo-sin-orden' }
  }
  const desdeCampos = seleccionDesdeCampos(q, r)
  return desdeCampos && seleccionValida(q, desdeCampos) ? { seleccion: desdeCampos, espacio: 'completo' } : null
}

function seleccionDesdeCampos(q: Question, r: RespuestaDelCliente): AnswerSelection | null {
  const num = (v: unknown) => (typeof v === 'number' && !Number.isNaN(v) ? v : null)
  const texto = typeof r.selectedText === 'string' ? r.selectedText.slice(0, 200) : undefined
  switch (q.type) {
    case 'multiple_choice':
    case 'missing_word':
      return { type: q.type, value: num(r.selectedAnswer) !== null && (r.selectedAnswer as number) >= 0 ? (r.selectedAnswer as number) : null }
    case 'true_false':
      return { type: 'true_false', value: typeof r.selectedAnswer === 'boolean' ? r.selectedAnswer : null }
    case 'numeric':
    case 'calculated':
      return { type: q.type, value: num(r.selectedValue), ...(texto ? { texto } : {}) }
    case 'short_answer':
    case 'essay':
      return { type: q.type, value: typeof r.selectedText === 'string' ? r.selectedText : '' }
    case 'multiple_response':
      return { type: 'multiple_response', value: Array.isArray(r.selectedAnswers) ? (r.selectedAnswers as number[]) : [] }
    case 'matching':
      return { type: 'matching', value: Array.isArray(r.selectedRights) ? (r.selectedRights as (string | null)[]) : [] }
    case 'ordering':
      return { type: 'ordering', value: Array.isArray(r.selectedOrder) ? (r.selectedOrder as number[]) : [] }
    case 'gapselect':
    case 'ddwtos':
      return { type: q.type, value: Array.isArray(r.selectedChoices) ? (r.selectedChoices as (number | null)[]) : [] }
    default:
      return null
  }
}

function seleccionVacia(q: Question): AnswerSelection {
  if (q.type === 'ordering') return { type: 'ordering', value: [] }
  if (q.type === 'gapselect' || q.type === 'ddwtos') return { type: q.type, value: [] }
  return { type: 'essay', value: '' }
}
