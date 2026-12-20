import { formatAttemptAnswerText } from '@/components/alumno/progreso/texto-de-respuesta'
import { normalizeQuestionText } from '@/lib/question-dedup'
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
  correcta: string
  /** CM3 · `quizId:índice` (la clave del Banco), solo si la consigna sigue siendo la que respondió el grupo. */
  clave?: string
}

/** CM3 · El cuestionario de la tarea, solo si es de la docente y tiene materia (lo comprueba el SQL). */
export interface CuestionarioDeLaTarea {
  quizId: number
  materiaId: number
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
  return `${limpio.slice(0, largo - 1).trimEnd()}…`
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

/** La clave de una pregunta: su `question_id`; las filas viejas sin él, su `question_index`. */
function claveDe(f: Fila): string {
  const id = typeof f.question_id === 'string' ? f.question_id.trim() : ''
  if (id) return `id:${id}`
  return `idx:${numero(f.question_index) ?? Number(f.question_index) ?? 0}`
}

/**
 * `filas`: una por alumno y pregunta del PRIMER intento de cada alumno que la tarea alcanza, con `user_id` (solo para contar,
 * no sale), `is_correct` y lo de la pregunta. Con menos de `MINIMO_DE_ALUMNOS` alumnos distintos, vacío.
 */
export function armarMasErradas(filas: readonly Fila[], cuestionario?: CuestionarioDeLaTarea | null): PreguntaMasErrada[] {
  const alumnos = new Set<string>()
  const porPregunta = new Map<string, { fila: Fila; indice: number; erraron: number; de: number }>()
  for (const f of filas) {
    if (typeof f.user_id === 'string') alumnos.add(f.user_id)
    // Sin corrección (una larga sin corregir) no cuenta: tiene su pantalla.
    if (typeof f.is_correct !== 'boolean') continue
    const clave = claveDe(f)
    const indice = Number(f.question_index)
    const actual = porPregunta.get(clave) ?? { fila: f, indice: Number.isFinite(indice) ? indice : 0, erraron: 0, de: 0 }
    actual.de += 1
    if (f.is_correct === false) actual.erraron += 1
    porPregunta.set(clave, actual)
  }
  if (alumnos.size < MINIMO_DE_ALUMNOS) return []
  return [...porPregunta.values()]
    .filter((p) => p.erraron > 0)
    .sort((a, b) => b.erraron - a.erraron || a.indice - b.indice)
    .slice(0, TOPE_DE_MAS_ERRADAS)
    .map((p) => {
      const completa = typeof p.fila.question_text === 'string' ? p.fila.question_text : ''
      const clave = claveDeRepaso(cuestionario, p.indice, completa)
      return {
        indice: p.indice,
        consigna: recortarConsigna(completa),
        tema: typeof p.fila.topic_name === 'string' && p.fila.topic_name.trim() ? p.fila.topic_name.trim() : null,
        erraron: p.erraron,
        de: p.de,
        correcta: correctaEnTexto(p.fila),
        ...(clave ? { clave } : {}),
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
