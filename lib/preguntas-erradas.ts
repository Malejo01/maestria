import { formatAttemptAnswerText } from '@/components/alumno/progreso/texto-de-respuesta'
import type { AttemptAnswer, QuestionType } from '@/lib/types'
import { claveDeRepaso, type CuestionarioDeLaTarea } from '@/lib/preguntas-de-la-tarea'
import { temaVisible } from '@/lib/tema-en-temario'
import { SIN_TEMA } from '@/lib/textos'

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
}

/** CH8b · Ancla estable de la sección «Lo que erró» (el enlace del filtro baja acá). */
export const ID_DE_LO_QUE_ERRO = 'lo-que-erro'

type Fila = Record<string, unknown>

const numero = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

/** CO3 · Las claves distintas de las erradas, en orden: varios intentos de la misma pregunta van una sola vez. */
export function clavesDeLasErradas(preguntas: readonly PreguntaErrada[]): string[] {
  return [...new Set(preguntas.flatMap((p) => (p.clave ? [p.clave] : [])))]
}

/** CO3 · Los temas distintos de las erradas que tienen clave, para tildarlos en Armar. */
export function temasDeLasErradas(preguntas: readonly PreguntaErrada[]): string[] {
  return [...new Set(preguntas.flatMap((p) => (p.clave && p.tema && p.tema !== SIN_TEMA ? [p.tema] : [])))]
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
    const clave = claveDeRepaso(cuestionario, indice, consigna)
    const esDeIndice = tipo === 'multiple_choice' || tipo === 'missing_word'
    // CH3 · Un tipo que guarda lo marcado en el payload y llega sin él: no sabemos qué marcó (ni, sin él, cuál era la correcta).
    const sinPayload = !payload || Object.keys(payload).length === 0
    if (!esDeIndice && sinPayload) {
      salida.push({
        id: Number(f.id),
        consigna,
        marco: '',
        correcta: '',
        tema: typeof f.topic_name === 'string' && f.topic_name ? temaVisible(f.topic_name, cuestionario?.temario ?? []) : null,
        sinDato: true,
        ...(clave ? { clave } : {}),
      })
      continue
    }
    salida.push({
      id: Number(f.id),
      consigna,
      marco: esDeIndice && (elegida === undefined || elegida < 0) ? '' : formatAttemptAnswerText(respuesta, 'selected'),
      correcta: formatAttemptAnswerText(respuesta, 'correct'),
      tema: typeof f.topic_name === 'string' && f.topic_name ? temaVisible(f.topic_name, cuestionario?.temario ?? []) : null,
      ...(clave ? { clave } : {}),
    })
  }
  return salida
}
