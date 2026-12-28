/**
 * BO5 · Del Banco a una tarea. Las preguntas elegidas en el Banco viajan a Armar por la URL (sus claves, que son
 * «quizId:índice» o «g:id»): la URL sobrevive a recargar y al botón Atrás, no hace falta un store, y Armar las vuelve
 * a pedir al servidor, que sólo devuelve las del banco de quien pide. Todo esto es puro.
 */
import type { PreguntaDelBanco } from '@/lib/banco'
import { MAX_PREGUNTAS_POR_TAREA } from '@/lib/modo-y-cantidad'
import { CATEGORIA_POR_DEFECTO } from '@/lib/importar-moodle-constantes'

/** Las claves que se aceptan de la URL: `12:3` (cuestionario:índice) o `g:5` (guardada). */
const CLAVE = /^(g:\d{1,9}|\d{1,9}:\d{1,4})$/
/** Una tarea lleva hasta MAX_PREGUNTAS_POR_TAREA preguntas: más claves que eso no tienen dónde ir. */
export const MAX_CLAVES = MAX_PREGUNTAS_POR_TAREA

/** Las claves con forma válida y sin repetir, SIN tope (para poder avisar cuántas sobran). */
export function clavesValidas(crudas: readonly string[]): string[] {
  return [...new Set(crudas.filter((c) => CLAVE.test(c)))]
}

/** Las claves que se aceptan de la URL: válidas, sin repetir y hasta el tope. */
export function clavesDeLaUrl(crudas: readonly string[]): string[] {
  return clavesValidas(crudas).slice(0, MAX_CLAVES)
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

/** CM6a · De dónde llega Armar: solo se reconoce `repaso` («Las que más erraron»); cualquier otro valor es el Banco de siempre. */
export function origenDeArmar(valor: string | null | undefined): 'repaso' | null {
  return valor === 'repaso' ? 'repaso' : null
}

/** CM3 · La dirección de Armar con esas claves cargadas y esos temas tildados (las claves válidas y los temas, sin repetir). */
export function urlDeArmarConClaves(materiaId: number, claves: readonly string[], temas: readonly string[], origen?: 'repaso', alumnoId?: string | null): string {
  const q = new URLSearchParams({ seccion: 'tareas', armar: '1', banco: '1', materia: String(materiaId) })
  if (origen === 'repaso') q.set('origen', 'repaso')
  for (const c of clavesValidas(claves)) q.append('preguntas', c)
  // L17-c · En el repaso, la categoría por defecto de lo importado no es un tema del programa.
  for (const tema of new Set(temas.map((t) => t.trim()).filter((t) => t && !(origen === 'repaso' && t === CATEGORIA_POR_DEFECTO)))) q.append('temas', tema)
  // CO3 · El alumno elegido (CE2): Armar lo valida contra la lista de la docente. Sin él, la URL es la de siempre.
  if (alumnoId) q.set('alumno', alumnoId)
  return `/teacher?${q.toString()}`
}

/** La dirección de Armar con las preguntas de `materiaId` cargadas y sus temas tildados. */
export function urlDeArmarConBanco(materiaId: number, elegidas: readonly PreguntaDelBanco[]): string {
  const deLaMateria = elegidas.filter((e) => e.materiaId === materiaId)
  return urlDeArmarConClaves(materiaId, deLaMateria.map((e) => e.clave), deLaMateria.map((e) => e.tema))
}
