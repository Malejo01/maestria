import type { Question } from '@/lib/types'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

export const TR = PAGINA_DEL_GRUPO.tareas.enVivo.respuesta

/**
 * AO1 · Seguimiento en vivo. Parte pura: arma, por alumno, la fila «1 2 3 …» de
 * lo que está rindiendo, con la numeración que ve el alumno. Sin base ni red.
 *
 * LA NUMERACIÓN. El alumno ve las preguntas en el orden en que están guardadas
 * en el cuestionario (`GET /api/student/assignments/[id]` las manda así y el
 * motor las recorre por índice: «Pregunta 6 de 10» es la sexta de la lista). Lo
 * que se baraja por alumno son las opciones, los pares y los pasos DENTRO de
 * una pregunta, no el orden de las preguntas. `ordenDelAlumno` es el único lugar
 * que decide ese orden: si algún día se baraja, se cambia acá y el docente sigue
 * viendo el mismo número que el alumno.
 */

/** Cuántos caracteres se mandan, como mucho, de una respuesta o un enunciado. */
const LARGO_MAXIMO_TEXTO = 400

export interface PreguntaNumerada {
  numero: number
  id: string
  enunciado: string
}

/** El orden en que el alumno ve las preguntas (hoy: el guardado). */
export function ordenDelAlumno(preguntas: readonly Question[]): Question[] {
  return [...preguntas]
}

export const cortar = (texto: string) => (texto.length > LARGO_MAXIMO_TEXTO ? `${texto.slice(0, LARGO_MAXIMO_TEXTO - 1)}…` : texto)

/** Las preguntas con su número (1, 2, 3…) y el enunciado, en el orden del alumno. */
export function numerarPreguntas(preguntas: readonly Question[]): PreguntaNumerada[] {
  return ordenDelAlumno(preguntas).map((q, i) => {
    const extra = 'text' in q && typeof q.text === 'string' && ['missing_word', 'gapselect', 'ddwtos'].includes(q.type) ? `\n${q.text}` : ''
    return { numero: i + 1, id: q.id, enunciado: cortar(`${q.question ?? ''}${extra}`.trim()) }
  })
}

// ── Lo que lee el servidor y lo que arma esta función ────────────────────────

export interface AlumnoParaEnVivo {
  userId: string
  nombre: string
  /** Intentos ya guardados en quiz_attempts: el que está en curso es `intentosGuardados + 1`. */
  intentosGuardados: number
}

/** Una fila de respuestas_reveladas (057). */
export interface ReveladaDeFila {
  userId: string
  questionId: string
  intentoClave: number
  seleccion: unknown
  isCorrect: boolean | null
  creadoEl: string
}

/** Una fila de progreso_en_vivo (060). Las fechas, en ISO. */
export interface ProgresoDeFila {
  userId: string
  questionId: string
  intentoClave: number
  respuesta: unknown
  respondida: boolean
  abiertaDesde: string
  actualizadaEl: string
}

/** AS3 · Una fila de pistas_en_tareas (063): en qué pregunta de qué intento pidió pista un alumno. */
export interface PistaDeFila {
  userId: string
  questionId: string
  intentoClave: number
}

export type EstadoDeCasilla = 'sin_responder' | 'abierta' | 'respondida'

export interface CasillaEnVivo {
  numero: number
  id: string
  estado: EstadoDeCasilla
  /** Sólo en tareas; `null` si no se corrige pregunta por pregunta (diagnóstico, ensayo, sin 057). */
  acierto: boolean | null
  respuesta: string | null
  /** AO7 · La correcta, para que el docente la compare. Sólo en tareas. */
  correcta: string | null
  /** AS3 · Pidió una pista en esta pregunta (sólo con la 063). */
  pidioPista: boolean
}

export type EstadoDeAlumno = 'sin_empezar' | 'rindiendo' | 'a_medias' | 'termino'

/** Sin actividad más de esto en el intento en curso: abrió y se fue. */
export const MINUTOS_PARA_DEJAR_A_MEDIAS = 30

export interface FilaEnVivo {
  userId: string
  nombre: string
  estado: EstadoDeAlumno
  /** El intento que se muestra (el de las casillas); `null` si todavía no empezó. */
  intento: number | null
  casillas: CasillaEnVivo[]
  /** La pregunta que tiene abierta ahora (sin responder) y desde cuándo; sólo con la 060. */
  abierta: { numero: number; desde: string } | null
  /** Lo último que hizo, en ISO. */
  ultimaActividad: string | null
}

export interface EntradaDeEnVivo {
  preguntas: readonly Question[]
  tipo: 'tarea' | 'diagnostico'
  alumnos: readonly AlumnoParaEnVivo[]
  reveladas: readonly ReveladaDeFila[]
  progreso: readonly ProgresoDeFila[]
  /** AS3 · Las pistas pedidas (063). Sin la 063, nada. */
  pistas?: readonly PistaDeFila[]
  /** Reloj (ms) para decidir «a medias»; por defecto, ahora. */
  ahora?: number
}

/** AO7 · Sin ningún latido más de esto, «rindiendo» ya no es cierto: dejó de responder. */
export const MINUTOS_SIN_LATIDO = 5

/** Cuántos minutos hace del último latido (entero hacia abajo), o `null` si no hay. */
export function minutosSinLatido(ultimaActividad: string | null, ahora: number): number | null {
  if (!ultimaActividad) return null
  return Math.max(0, Math.floor((ahora - new Date(ultimaActividad).getTime()) / 60_000))
}

/**
 * AO7 · Lo que se muestra de cada alumno según el reloj de quien mira: un
 * «rindiendo» cuyo último latido tiene más de MINUTOS_SIN_LATIDO pasa a «dejó de
 * responder» (y no cuenta como rindiendo). Los 30 minutos de «a medias» siguen
 * siendo del servidor.
 */
export type EstadoVisible = EstadoDeAlumno | 'dejo_de_responder'
export function estadoVisible(fila: Pick<FilaEnVivo, 'estado' | 'ultimaActividad'>, ahora: number): EstadoVisible {
  if (fila.estado !== 'rindiendo') return fila.estado
  const min = minutosSinLatido(fila.ultimaActividad, ahora)
  return min !== null && ahora - new Date(fila.ultimaActividad as string).getTime() > MINUTOS_SIN_LATIDO * 60_000 ? 'dejo_de_responder' : 'rindiendo'
}

/**
 * LS13 · ¿Vale la pena decir «Tiene abierta la pregunta N, hace X»? No si el
 * último latido es viejo (más de MINUTOS_SIN_LATIDO) ni si la pregunta quedó
 * abierta hace más que el «a medias»: un «hace 58 h» no es de quien rinde ahora.
 */
export function abiertaVigente(fila: Pick<FilaEnVivo, 'abierta' | 'ultimaActividad'>, ahora: number): boolean {
  if (!fila.abierta) return false
  if (fila.ultimaActividad && ahora - new Date(fila.ultimaActividad).getTime() > MINUTOS_SIN_LATIDO * 60_000) return false
  return ahora - new Date(fila.abierta.desde).getTime() <= MINUTOS_PARA_DEJAR_A_MEDIAS * 60_000
}

/** AO7 · Cuántos están rindiendo de verdad ahora (sin los que dejaron de responder). */
export function contarRindiendo(filas: readonly Pick<FilaEnVivo, 'estado' | 'ultimaActividad'>[], ahora: number): number {
  return filas.filter((f) => estadoVisible(f, ahora) === 'rindiendo').length
}

/** AO7 · «3 de 14 respondidas · 1 ✓ 1 ✗» para filas largas: los números de la fila. */
export function resumenDeCasillas(casillas: readonly CasillaEnVivo[]): { respondidas: number; total: number; correctas: number; incorrectas: number } {
  return {
    respondidas: casillas.filter((c) => c.estado === 'respondida').length,
    total: casillas.length,
    correctas: casillas.filter((c) => c.estado === 'respondida' && c.acierto === true).length,
    incorrectas: casillas.filter((c) => c.estado === 'respondida' && c.acierto === false).length,
  }
}

/** Lo más que se guarda de una respuesta en curso (serializada). */
export const BYTES_MAXIMOS_RESPUESTA = 8 * 1024

/**
 * La selección acotada que se guarda en progreso_en_vivo: sólo `type`, `value` y
 * `texto` (si es texto), nunca el objeto del cliente entero. `null` si pesa más
 * de ~8 KB serializada. Quien llama ya validó la forma con `seleccionValida`.
 */
export function seleccionAcotada(seleccion: unknown): { type: string; value: unknown; texto?: string } | null {
  if (!seleccion || typeof seleccion !== 'object') return null
  const s = seleccion as { type?: unknown; value?: unknown; texto?: unknown }
  if (typeof s.type !== 'string') return null
  const acotada = { type: s.type, value: s.value, ...(typeof s.texto === 'string' ? { texto: s.texto } : {}) }
  return JSON.stringify(acotada).length > BYTES_MAXIMOS_RESPUESTA ? null : acotada
}
