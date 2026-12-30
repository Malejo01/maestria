import { partirFormulas } from '@/lib/partir-formulas'
import { erradasPorLaMitad } from '@/lib/resumen-de-tarea'
import { formatAttemptAnswerText } from '@/components/alumno/progreso/texto-de-respuesta'
import { normalizeQuestionText } from '@/lib/question-dedup'
import { esTipoMoodle } from '@/lib/tipos-moodle'
import type { AttemptAnswer, QuestionType } from '@/lib/types'

/**
 * CL3 · «Las que más erraron» de una tarea del grupo. Pura: arma, ordena y recorta lo que lee
 * `lib/preguntas-de-la-tarea-server.ts`. Cuenta el primer intento de cada alumno (el servidor ya trae
 * solo ese), solo las preguntas con corrección, y sin nombres: no sale ningún id de alumno.
 */

/** Cuántas preguntas se muestran. */
export const TOPE_DE_MAS_ERRADAS = 5
/** Desde cuántos alumnos que la hicieron se muestra. Con uno solo ya está «Lo que erró». */
export const MINIMO_DE_ALUMNOS = 2
/** Largo máximo de la consigna que se manda a la pantalla. */
export const LARGO_DE_CONSIGNA = 160

type Fila = Record<string, unknown>

/** Una pregunta de la lista: cuántos la erraron de cuántos la respondieron con corrección. */
export interface PreguntaMasErrada {
  /** Posición en el cuestionario (la de `question_index`). */
  indice: number
  consigna: string
  tema: string | null
  erraron: number
  de: number
  /** Vacía en las que no tienen respuesta única (larga, corta): ver `criterio`. */
  correcta: string
  /** EQB33.2 · En las largas y cortas: los criterios de la rúbrica o las respuestas que se aceptan, si la fila los trae. */
  criterio?: { tipo: 'rubrica' | 'aceptadas'; textos: string[] }
  /** CM3 · `quizId:índice` (la clave del Banco), solo si la consigna sigue siendo la que respondió el grupo. */
  clave?: string
  /** CN3 · La incorrecta que más eligieron entre quienes la erraron (por texto), si hay al menos 2 iguales y sin empate. */
  masElegida?: { texto: string; veces: number }
  /**
   * CR3 · Cómo respondió el grupo cada opción (solo opción múltiple y palabra faltante), en el orden de las opciones de la primera fila.
   * Es un conteo por texto, sin nombres: las opciones se mezclan por alumno. La correcta lleva `de - erraron`.
   */
  porOpcion?: { texto: string; veces: number; correcta: boolean }[]
  /** CR3 · Cuántos no tienen marca legible (fila vieja): lo que falta para que `porOpcion` sume `de`. Solo si es mayor que 0. */
  sinLeer?: number
}

/** CM3 · El cuestionario de la tarea, solo si es de la docente y tiene materia (lo comprueba el SQL). */
export interface CuestionarioDeLaTarea {
  quizId: number
  materiaId: number
  /** Solo con `question`: es lo único que se compara y lo único que se trae de la base. */
  preguntas: readonly unknown[]
}

/**
 * CM3 · La clave `quizId:índice` de una pregunta, o `null` si la consigna que respondió el grupo ya no es la del cuestionario
 * (la docente lo editó después de mandar la tarea). Compara la consigna normalizada y entera, no la recortada.
 */
export function claveDeRepaso(cuestionario: CuestionarioDeLaTarea | null | undefined, indice: number, consignaRespondida: string): string | null {
  if (!cuestionario || !Number.isInteger(indice) || indice < 0) return null
  const actual = cuestionario.preguntas[indice]
  if (!actual || typeof actual !== 'object') return null
  const texto = String((actual as Record<string, unknown>).question ?? '')
  const a = normalizeQuestionText(texto)
  if (!a || a !== normalizeQuestionText(consignaRespondida)) return null
  return `${cuestionario.quizId}:${indice}`
}

export function recortarConsigna(texto: string, largo = LARGO_DE_CONSIGNA): string {
  const limpio = texto.replace(/\s+/g, ' ').trim()
  if (limpio.length <= largo) return limpio
  // EQD6.1 · Una fórmula partida al medio se vería en crudo: se corta antes de ella (o va entera, si es lo primero).
  let fin = largo - 1
  let desde = 0
  for (const pedazo of partirFormulas(limpio)) {
    const hasta = desde + pedazo.texto.length
    if (pedazo.formula && desde < fin && fin < hasta) {
      fin = desde > 0 ? desde : hasta
      break
    }
    desde = hasta
  }
  return `${limpio.slice(0, fin).trimEnd()}…`
}

const numero = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** La respuesta correcta en texto; las filas de antes de la 013 solo traen las columnas sueltas. */
function correctaEnTexto(f: Fila): string {
  const tipo = (typeof f.question_type === 'string' && f.question_type ? f.question_type : 'multiple_choice') as QuestionType
  const payload = f.answer_payload && typeof f.answer_payload === 'object' ? (f.answer_payload as Record<string, unknown>) : null
  const opciones = Array.isArray(f.options) ? (f.options as unknown[]).map(String) : Array.isArray(payload?.options) ? (payload.options as unknown[]).map(String) : []
  const respuesta: AttemptAnswer = {
    id: String(f.id ?? ''),
    question_id: '',
    question_text: typeof f.question_text === 'string' ? f.question_text : '',
    question_type: tipo,
    options: opciones,
    selected_answer: numero(f.selected_answer) ?? numero(payload?.selectedAnswer),
    correct_answer: numero(f.correct_answer) ?? numero(payload?.correctAnswer),
    answer_payload: payload,
    is_correct: false,
    explanation: '',
    topic_name: '',
  }
  try {
    return formatAttemptAnswerText(respuesta, 'correct')
  } catch {
    return ''
  }
}

/**
 * EQB33.2 · La pregunta sin respuesta única (larga o corta, también una larga guardada como corta); `null` si no es de esas.
 * Los textos pueden venir vacíos: entonces no se muestra nada.
 */
function sinRespuestaUnica(f: Fila): { tipo: 'rubrica' | 'aceptadas'; textos: string[] } | null {
  const guardado = typeof f.question_type === 'string' && f.question_type ? f.question_type : 'multiple_choice'
  const payload = f.answer_payload && typeof f.answer_payload === 'object' ? (f.answer_payload as Record<string, unknown>) : null
  const tipo = guardado === 'short_answer' && esTipoMoodle(payload?.tipo) ? payload?.tipo : guardado
  if (tipo !== 'essay' && tipo !== 'short_answer') return null
  const lista = tipo === 'essay' ? payload?.rubrica : payload?.acceptedAnswers
  const textos = (Array.isArray(lista) ? (lista as unknown[]) : [])
    .map((x) => (tipo === 'essay' ? (x as { criterio?: unknown } | null)?.criterio : x))
    .filter((x): x is string => typeof x === 'string' && x.trim() !== '')
  return { tipo: tipo === 'essay' ? 'rubrica' : 'aceptadas', textos }
}

/** CN3 · Largo máximo del texto de la incorrecta más elegida. */
export const LARGO_DE_ELEGIDA = 80

/**
 * CN3 · Lo que eligió el alumno en una fila incorrecta, en texto (no letra: las opciones se mezclan por alumno).
 * Solo opción única y numérica; `null` si no hay marca o es de otro tipo. Las filas viejas usan el `selected_answer` suelto.
 */
function elegidaEnTexto(f: Fila): { clave: string; texto: string } | null {
  const tipo = typeof f.question_type === 'string' && f.question_type ? f.question_type : 'multiple_choice'
  const payload = f.answer_payload && typeof f.answer_payload === 'object' ? (f.answer_payload as Record<string, unknown>) : null
  if (tipo === 'numeric') {
    const valor = numero(payload?.selectedValue)
    if (valor === undefined) return null
    const escrito = typeof payload?.selectedText === 'string' && payload.selectedText.trim() ? payload.selectedText.trim() : String(valor)
    return { clave: `n:${valor}`, texto: escrito }
  }
  if (tipo !== 'multiple_choice' && tipo !== 'missing_word') return null
  const indice = numero(f.selected_answer) ?? numero(payload?.selectedAnswer)
  if (indice === undefined || !Number.isInteger(indice) || indice < 0) return null
  const opciones = Array.isArray(f.options) && f.options.length > 0 ? f.options : Array.isArray(payload?.options) ? (payload.options as unknown[]) : []
  const texto = opciones[indice]
  if (texto === undefined || texto === null) return null
  const limpio = String(texto).replace(/\s+/g, ' ').trim()
  return limpio ? { clave: limpio.toLowerCase(), texto: limpio } : null
}

/** CN3 · La más elegida: al menos 2 y sin empate en el primer puesto. */
function masElegidaDe(conteo: Map<string, { texto: string; veces: number }>): { texto: string; veces: number } | undefined {
  const orden = [...conteo.values()].sort((a, b) => b.veces - a.veces)
  if (!orden[0] || orden[0].veces < 2) return undefined
  if (orden[1] && orden[1].veces === orden[0].veces) return undefined
  return { texto: recortarConsigna(orden[0].texto, LARGO_DE_ELEGIDA), veces: orden[0].veces }
}

/**
 * CR3 · El conteo por opción de una pregunta. `null` si no tiene opciones fijas (numérica, corta, V/F) o la fila no las trae.
 * Nunca inventa una opción: lo que no se puede ubicar en una opción queda como `sinLeer`.
 */
function porOpcionDe(f: Fila, erraron: number, de: number, elegidas: Map<string, { texto: string; veces: number }>): { porOpcion: NonNullable<PreguntaMasErrada['porOpcion']>; sinLeer: number } | null {
  const tipo = typeof f.question_type === 'string' && f.question_type ? f.question_type : 'multiple_choice'
  if (tipo !== 'multiple_choice' && tipo !== 'missing_word') return null
  const payload = f.answer_payload && typeof f.answer_payload === 'object' ? (f.answer_payload as Record<string, unknown>) : null
  const crudas = Array.isArray(f.options) && f.options.length > 0 ? f.options : Array.isArray(payload?.options) ? (payload.options as unknown[]) : []
  const opciones = crudas.map((o) => (o === undefined || o === null ? '' : String(o).replace(/\s+/g, ' ').trim()))
  const indiceCorrecta = numero(f.correct_answer) ?? numero(payload?.correctAnswer)
  if (opciones.length < 2 || indiceCorrecta === undefined || !Number.isInteger(indiceCorrecta) || !opciones[indiceCorrecta]) return null
  const claveCorrecta = opciones[indiceCorrecta].toLowerCase()
  const vistas = new Set<string>()
  const porOpcion: NonNullable<PreguntaMasErrada['porOpcion']> = []
  for (const texto of opciones) {
    if (!texto) continue
    const clave = texto.toLowerCase()
    if (vistas.has(clave)) continue
    vistas.add(clave)
    const correcta = clave === claveCorrecta
    porOpcion.push({ texto, veces: correcta ? Math.max(0, de - erraron) : (elegidas.get(clave)?.veces ?? 0), correcta })
  }
  const suma = porOpcion.reduce((total, o) => total + o.veces, 0)
  return { porOpcion, sinLeer: Math.max(0, de - suma) }
}

/** La clave de una pregunta: su `question_id`; las filas viejas sin él, su `question_index`. */
function claveDe(f: Fila): string {
  const id = typeof f.question_id === 'string' ? f.question_id.trim() : ''
  if (id) return `id:${id}`
  return `idx:${numero(f.question_index) ?? Number(f.question_index) ?? 0}`
}

/** Las preguntas con al menos un error, de la más errada a la menos, sin recortar. */
function erradasEnOrden(filas: readonly Fila[]) {
  const alumnos = new Set<string>()
  const porPregunta = new Map<string, { fila: Fila; indice: number; erraron: number; de: number; elegidas: Map<string, { texto: string; veces: number }> }>()
  for (const f of filas) {
    if (typeof f.user_id === 'string') alumnos.add(f.user_id)
    // Sin corrección (una larga sin corregir) no cuenta: tiene su pantalla.
    if (typeof f.is_correct !== 'boolean') continue
    const clave = claveDe(f)
    const indice = Number(f.question_index)
    const actual = porPregunta.get(clave) ?? { fila: f, indice: Number.isFinite(indice) ? indice : 0, erraron: 0, de: 0, elegidas: new Map() }
    actual.de += 1
    if (f.is_correct === false) {
      actual.erraron += 1
      const elegida = elegidaEnTexto(f)
      if (elegida) {
        const previa = actual.elegidas.get(elegida.clave)
        actual.elegidas.set(elegida.clave, { texto: previa?.texto ?? elegida.texto, veces: (previa?.veces ?? 0) + 1 })
      }
    }
    porPregunta.set(clave, actual)
  }
  if (alumnos.size < MINIMO_DE_ALUMNOS) return []
  return [...porPregunta.values()].filter((p) => p.erraron > 0).sort((a, b) => b.erraron - a.erraron || a.indice - b.indice)
}

/** EQD6.1 · Cuántas erró la mitad o más, contando todas y no solo las de la lista. */
export function cuantasPorLaMitad(filas: readonly Fila[]): number {
  return erradasPorLaMitad(erradasEnOrden(filas))
}

/**
 * `filas`: una por alumno y pregunta del PRIMER intento de cada alumno que la tarea alcanza, con `user_id` (solo para contar,
 * no sale), `is_correct` y lo de la pregunta. Con menos de `MINIMO_DE_ALUMNOS` alumnos distintos, vacío.
 */
export function armarMasErradas(filas: readonly Fila[], cuestionario?: CuestionarioDeLaTarea | null): PreguntaMasErrada[] {
  return erradasEnOrden(filas)
    .slice(0, TOPE_DE_MAS_ERRADAS)
    .map((p) => {
      const completa = typeof p.fila.question_text === 'string' ? p.fila.question_text : ''
      const clave = claveDeRepaso(cuestionario, p.indice, completa)
      const criterio = sinRespuestaUnica(p.fila)
      const correcta = criterio ? '' : correctaEnTexto(p.fila)
      let masElegida = masElegidaDe(p.elegidas)
      // Guarda: nunca mostrar la correcta como «lo que más eligieron» (datos viejos o raros).
      if (masElegida && masElegida.texto.replace(/\s+/g, ' ').trim() === correcta.replace(/\s+/g, ' ').trim()) masElegida = undefined
      const conteo = porOpcionDe(p.fila, p.erraron, p.de, p.elegidas)
      return {
        indice: p.indice,
        consigna: recortarConsigna(completa),
        tema: typeof p.fila.topic_name === 'string' && p.fila.topic_name.trim() ? p.fila.topic_name.trim() : null,
        erraron: p.erraron,
        de: p.de,
        correcta,
        ...(criterio && criterio.textos.length > 0 ? { criterio } : {}),
        ...(clave ? { clave } : {}),
        ...(masElegida ? { masElegida } : {}),
        ...(conteo ? { porOpcion: conteo.porOpcion, ...(conteo.sinLeer > 0 ? { sinLeer: conteo.sinLeer } : {}) } : {}),
      }
    })
}

/**
 * CL3 · Las filas llegan ordenadas por `question_index`. Si la lectura llegó al tope, la última pregunta pudo quedar
 * cortada a mitad de los alumnos: se descarta para no mostrar un conteo sesgado.
 */
export function sinLaPreguntaCortada<F extends Record<string, unknown>>(filas: F[], tope: number): F[] {
  if (filas.length < tope || filas.length === 0) return filas
  const ultima = filas[filas.length - 1].question_index
  return filas.filter((f) => f.question_index !== ultima)
}
