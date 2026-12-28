import { formatAttemptAnswerText } from '@/components/alumno/progreso/texto-de-respuesta'
import type { AttemptAnswer, QuestionType } from '@/lib/types'
import { claveDeRepaso, type CuestionarioDeLaTarea } from '@/lib/preguntas-de-la-tarea'
import { CATEGORIA_POR_DEFECTO } from '@/lib/importar-moodle-constantes'

/**
 * CE7a · Lo que erró un alumno en una tarea, de las preguntas cerradas (opción múltiple, verdadero o falso, numérica…).
 * Las cortas y las largas tienen su propia pantalla: acá no entran. Pura: arma las filas que lee
 * `preguntasErradasDelAlumno` (lib/revision-del-alumno-server.ts).
 */
export interface PreguntaErrada {
  id: number
  consigna: string
  /** Lo que marcó el alumno, ya en texto («B) París»); vacío si no respondió. */
  marco: string
  /** La respuesta correcta, ya en texto. */
  correcta: string
  tema: string | null
  /** CH3 · Verdadero: el tipo guarda lo marcado en `answer_payload` y la fila llegó sin él. No es «no respondió»: falta el dato. */
  sinDato?: true
  /** CO3 · `quizId:índice` si la consigna sigue siendo la del cuestionario de la docente (la misma comprobación de CM3). */
  clave?: string
  /** C391 · Cuántas respuestas erradas resume esta fila (la consulta trae una por pregunta). Sin él, una. */
  veces?: number
  /** EQE4.5 · La docente corrigió la respuesta correcta después de que rindiera, y a esta respuesta le cambió la nota. */
  claveCorregida?: true
}

/** CH8b · Ancla estable de la sección «Lo que erró» (el enlace del filtro baja acá). */
export const ID_DE_LO_QUE_ERRO = 'lo-que-erro'

type Fila = Record<string, unknown>

const numero = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** CO3 · Las claves distintas de las erradas, en orden: varios intentos de la misma pregunta van una sola vez. */
export function clavesDeLasErradas(preguntas: readonly PreguntaErrada[]): string[] {
  return [...new Set(preguntas.flatMap((p) => (p.clave ? [p.clave] : [])))]
}

/** CO3 · Los temas distintos de las erradas que tienen clave, para tildarlos en Armar. L17-c · La categoría por defecto de lo importado no es un tema. */
export function temasDeLasErradas(preguntas: readonly PreguntaErrada[]): string[] {
  return [...new Set(preguntas.flatMap((p) => (p.clave && p.tema && p.tema !== CATEGORIA_POR_DEFECTO ? [p.tema] : [])))]
}

export type PreguntaAgrupada = PreguntaErrada & { veces: number }

const parejo = (texto: string) => texto.replace(/\s+/g, ' ').trim()

/**
 * L17-c · Qué filas son la misma pregunta. Las filas son de UNA tarea y no traen id de pregunta: va la clave (`quizId:índice`);
 * sin ella, la consigna y la correcta (sin la letra, que cambia si se mezclan las opciones). No se usa `normalizeQuestionText`:
 * borra los signos y juntaría «2 + 3» con «2 - 3».
 */
const claveDeGrupo = (p: PreguntaErrada) => p.clave ?? JSON.stringify([parejo(p.consigna), parejo(p.correcta).replace(/^[A-Z]\) /, '')])

/** L17-c · Una entrada por pregunta, en el orden en que aparecen, con los datos del intento más nuevo (el id de respuesta más alto). */
export function agruparErradas(filas: readonly PreguntaErrada[]): PreguntaAgrupada[] {
  const grupos = new Map<string, PreguntaAgrupada>()
  for (const fila of filas) {
    const clave = claveDeGrupo(fila)
    const previa = grupos.get(clave)
    if (!previa) {
      grupos.set(clave, { ...fila, veces: fila.veces ?? 1 })
      continue
    }
    const [ultima, otra] = fila.id > previa.id ? [fila, previa] : [previa, fila]
    grupos.set(clave, { ...ultima, correcta: ultima.correcta || otra.correcta, veces: previa.veces + (fila.veces ?? 1) })
  }
  return [...grupos.values()]
}

/**
 * C392 · `question_index` es el lugar entre las respondidas, no el de la pregunta: si ahí no está, vale la única del
 * cuestionario con esa consigna. Con más de una no se adivina.
 */
function claveEnElCuestionario(cuestionario: CuestionarioDeLaTarea | null | undefined, indice: number, consigna: string): string | null {
  const enSuLugar = claveDeRepaso(cuestionario, indice, consigna)
  if (enSuLugar) return enSuLugar
  const iguales = (cuestionario?.preguntas ?? []).flatMap((_, i) => claveDeRepaso(cuestionario, i, consigna) ?? [])
  return iguales.length === 1 ? iguales[0] : null
}

export function armarPreguntasErradas(filas: readonly Fila[], cuestionario?: CuestionarioDeLaTarea | null): PreguntaErrada[] {
  const salida: PreguntaErrada[] = []
  for (const f of filas) {
    const tipo = (typeof f.question_type === 'string' && f.question_type ? f.question_type : 'multiple_choice') as QuestionType
    // Las cortas y las largas se corrigen en la otra lista.
    if (tipo === 'short_answer' || tipo === 'essay') continue
    const consigna = typeof f.question_text === 'string' ? f.question_text.trim() : ''
    if (!consigna) continue
    const payload = f.answer_payload && typeof f.answer_payload === 'object' ? (f.answer_payload as Record<string, unknown>) : null
    // Antes de la 013 (y todavía hoy en opción múltiple) van las columnas sueltas; si no están, el payload.
    const opciones = Array.isArray(f.options) ? (f.options as unknown[]).map(String) : Array.isArray(payload?.options) ? (payload.options as unknown[]).map(String) : []
    const elegida = numero(f.selected_answer) ?? numero(payload?.selectedAnswer)
    const correcta = numero(f.correct_answer) ?? numero(payload?.correctAnswer)
    const respuesta: AttemptAnswer = {
      id: String(f.id),
      question_id: '',
      question_text: consigna,
      question_type: tipo,
      options: opciones,
      selected_answer: elegida,
      correct_answer: correcta,
      answer_payload: payload,
      is_correct: false,
      explanation: '',
      topic_name: typeof f.topic_name === 'string' ? f.topic_name : '',
    }
    const indice = typeof f.question_index === 'number' ? f.question_index : Number(f.question_index)
    const clave = claveEnElCuestionario(cuestionario, indice, consigna)
    const esDeIndice = tipo === 'multiple_choice' || tipo === 'missing_word'
    const veces = Number(f.veces) > 1 ? { veces: Number(f.veces) } : {}
    // CH3 · Un tipo que guarda lo marcado en el payload y llega sin él: no sabemos qué marcó (ni, sin él, cuál era la correcta).
    const sinPayload = !payload || Object.keys(payload).length === 0
    if (!esDeIndice && sinPayload) {
      salida.push({
        id: Number(f.id),
        consigna,
        marco: '',
        correcta: '',
        tema: typeof f.topic_name === 'string' && f.topic_name ? f.topic_name : null,
        sinDato: true,
        ...(clave ? { clave } : {}),
        ...veces,
      })
      continue
    }
    salida.push({
      id: Number(f.id),
      consigna,
      marco: esDeIndice && (elegida === undefined || elegida < 0) ? '' : formatAttemptAnswerText(respuesta, 'selected'),
      correcta: formatAttemptAnswerText(respuesta, 'correct'),
      tema: typeof f.topic_name === 'string' && f.topic_name ? f.topic_name : null,
      ...(payload?.claveCorregida === true ? { claveCorregida: true as const } : {}),
      ...(clave ? { clave } : {}),
      ...veces,
    })
  }
  return salida
}
