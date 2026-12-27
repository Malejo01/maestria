/**
 * EQC15.1 · La misma tarea en dos pestañas. Cada una escribía el borrador con lo que tenía en memoria y borraba lo de la
 * otra, y una podía seguir respondiendo (y volver a entregar) lo que en la otra ya se había entregado.
 */
import { cargarBorrador, esPractica, guardarBorrador, huellaDePregunta, type Almacen, type Borrador } from './borrador-cuestionario'
import { isGraded } from './answer-grading'
import type { Answer, Question } from './types'

/** Las dos listas juntas. De una misma pregunta vale la ya guardada (la primera), salvo que esté sin corregir y la otra no. */
export function unirRespuestas(propias: Answer[], guardadas: Answer[]): Answer[] {
  const porPregunta = new Map(guardadas.map((a) => [a.questionId, a]))
  for (const a of propias) {
    const guardada = porPregunta.get(a.questionId)
    if (!guardada || (!isGraded(guardada) && isGraded(a))) porPregunta.set(a.questionId, a)
  }
  return [...porPregunta.values()]
}

function mismasPreguntas(a: Borrador, b: Borrador): boolean {
  if (a.ordenDePreguntas.length !== b.ordenDePreguntas.length) return false
  const huellas = new Map(a.ordenDePreguntas.map((id, i) => [id, a.huellas[i]]))
  return b.ordenDePreguntas.every((id, i) => huellas.get(id) === b.huellas[i])
}

/** En «Repasar hoy» se mezclan tareas y los ids se repiten: ahí un id no dice de qué pregunta es la respuesta. */
const conIdsRepetidos = (ids: string[]) => new Set(ids).size !== ids.length

/** Como `guardarBorrador`, pero sin borrar las respuestas que ya estaban guardadas de estas mismas preguntas. */
export function guardarSumando(almacen: Almacen | null, viewerId: string, borrador: Borrador): boolean {
  // La práctica tiene una sola ranura y lo que hay puede ser de una vuelta abandonada: se guarda como siempre.
  if (esPractica(borrador.id) || conIdsRepetidos(borrador.ordenDePreguntas)) return guardarBorrador(almacen, viewerId, borrador)
  const antes = cargarBorrador(almacen, viewerId, borrador.id)
  const todo = antes && mismasPreguntas(antes, borrador) ? { ...borrador, answers: unirRespuestas(borrador.answers, antes.answers) } : borrador
  return guardarBorrador(almacen, viewerId, todo)
}

/** ¿Es un borrador de estas preguntas, sin cambios? (Las huellas, como al retomar.) */
export function esDeEstasPreguntas(borrador: Borrador, preguntas: Question[]): boolean {
  const huellas = new Map(borrador.ordenDePreguntas.map((id, i) => [id, borrador.huellas[i]]))
  return huellas.size === preguntas.length && preguntas.every((q) => huellas.get(q.id) === huellaDePregunta(q))
}

/**
 * El cuestionario abierto, con lo respondido en otra pestaña. `null` si no trae nada nuevo. Las respondidas quedan antes y
 * las que faltan después, así «Siguiente» no vuelve a ninguna; la que está en pantalla sigue en pantalla salvo que ya se
 * haya respondido allá.
 */
export function sumarDeOtraPestana(
  estado: { questions: Question[]; answers: Answer[]; currentIndex: number },
  guardadas: Answer[],
): { questions: Question[]; answers: Answer[]; currentIndex: number; todas: boolean } | null {
  if (conIdsRepetidos(estado.questions.map((q) => q.id))) return null
  const ids = new Set(estado.questions.map((q) => q.id))
  const aca = new Set(estado.answers.map((a) => a.questionId))
  const nuevas = guardadas.filter((a) => ids.has(a.questionId) && !aca.has(a.questionId))
  if (nuevas.length === 0) return null

  const answers = unirRespuestas(estado.answers, guardadas.filter((a) => ids.has(a.questionId)))
  const respondidas = new Set(answers.map((a) => a.questionId))
  const enPantalla = estado.questions[estado.currentIndex]
  const faltan = estado.questions.filter((q) => !respondidas.has(q.id))
  const sigue = enPantalla && (aca.has(enPantalla.id) || !respondidas.has(enPantalla.id)) ? enPantalla : faltan[0]
  if (!sigue) return { questions: estado.questions, answers, currentIndex: estado.currentIndex, todas: true }
  const antes = estado.questions.filter((q) => respondidas.has(q.id) && q.id !== sigue.id)
  return { questions: [...antes, sigue, ...faltan.filter((q) => q.id !== sigue.id)], answers, currentIndex: antes.length, todas: faltan.length === 0 }
}

/** Una tarea entregada desde este aparato: con qué intento. Lo lee la pestaña que la tenía abierta. */
export const claveDeEntrega = (viewerId: string, id: string) => `maestria:entregada:${viewerId}:${id}`

export function leerEntrega(almacen: Almacen | null, viewerId: string, id: string): string | null {
  try {
    return almacen?.getItem(claveDeEntrega(viewerId, id)) ?? null
  } catch {
    return null
  }
}

export function marcarEntrega(almacen: Almacen | null, viewerId: string, id: string, intento: string): void {
  try {
    almacen?.setItem(claveDeEntrega(viewerId, id), intento)
  } catch {
    // Sin lugar para escribir, la otra pestaña no se entera: como antes.
  }
}

/** El servidor no la aceptó: la marca de ese intento se saca. */
export function olvidarEntrega(almacen: Almacen | null, viewerId: string, id: string, intento: string): void {
  try {
    if (leerEntrega(almacen, viewerId, id) === intento) almacen?.removeItem(claveDeEntrega(viewerId, id))
  } catch {
    // Nada que hacer.
  }
}

/** «Empezar de nuevo»: las otras pestañas de esa tarea no tienen que volver a guardar lo que se descartó. */
export const claveDeReinicio = (viewerId: string, id: string) => `maestria:reinicio:${viewerId}:${id}`

export function marcarReinicio(almacen: Almacen | null, viewerId: string, id: string): void {
  try {
    almacen?.setItem(claveDeReinicio(viewerId, id), `${Date.now()}-${Math.random().toString(36).slice(2)}`)
  } catch {
    // Sin lugar para escribir, la otra pestaña no se entera: como antes.
  }
}
