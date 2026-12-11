/**
 * BO5 · Del Banco a una tarea. Las preguntas elegidas en el Banco viajan a Armar por la URL (sus claves, que son
 * «quizId:índice» o «g:id»): la URL sobrevive a recargar y al botón Atrás, no hace falta un store, y Armar las vuelve
 * a pedir al servidor, que sólo devuelve las del banco de quien pide. Todo esto es puro.
 */
import type { PreguntaDelBanco } from '@/lib/banco'

/** Las claves que se aceptan de la URL: `12:3` (cuestionario:índice) o `g:5` (guardada). */
const CLAVE = /^(g:\d{1,9}|\d{1,9}:\d{1,4})$/
export const MAX_CLAVES = 60

export function clavesDeLaUrl(crudas: readonly string[]): string[] {
  const vistas = new Set<string>()
  for (const c of crudas) {
    if (CLAVE.test(c)) vistas.add(c)
    if (vistas.size >= MAX_CLAVES) break
  }
  return [...vistas]
}

/** Las materias de lo elegido (sin las preguntas que no tienen materia) y cuántas preguntas tiene cada una. */
export function materiasDeLasElegidas(elegidas: readonly PreguntaDelBanco[]): { id: number; nombre: string; cuantas: number }[] {
  const porMateria = new Map<number, { id: number; nombre: string; cuantas: number }>()
  for (const e of elegidas) {
    if (e.materiaId === null) continue
    const actual = porMateria.get(e.materiaId)
    if (actual) actual.cuantas += 1
    else porMateria.set(e.materiaId, { id: e.materiaId, nombre: e.materia, cuantas: 1 })
  }
  return [...porMateria.values()]
}

/** La dirección de Armar con las preguntas de `materiaId` cargadas y sus temas tildados. */
export function urlDeArmarConBanco(materiaId: number, elegidas: readonly PreguntaDelBanco[]): string {
  const deLaMateria = elegidas.filter((e) => e.materiaId === materiaId)
  const q = new URLSearchParams({ seccion: 'tareas', armar: '1', banco: '1', materia: String(materiaId) })
  for (const e of deLaMateria) q.append('preguntas', e.clave)
  for (const tema of new Set(deLaMateria.map((e) => e.tema.trim()).filter(Boolean))) q.append('temas', tema)
  return `/teacher?${q.toString()}`
}
