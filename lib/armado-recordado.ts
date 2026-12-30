import { QUESTION_TYPE_OPTIONS } from './question-types'
import { MAX_PREGUNTAS_POR_TAREA } from './modo-y-cantidad'
import type { QuestionType } from './types'

/**
 * L63 · Lo elegido al armar una tarea (ids de temas, modo, cantidad y tipos; nada de texto libre), guardado en la pestaña mientras no
 * llegó la primera pregunta: hasta ahí no hay borrador, y una recarga lo perdía. Puro: el almacén se inyecta.
 */
export interface Armado {
  temas: string[]
  modo: 'teorico' | 'practico' | 'mixto'
  cantidad: number
  tipos: QuestionType[]
}
type AlmacenDeLaPestana = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>

const PREFIJO = 'maestria:armar:'
const VERSION = 1
const VIGENCIA_MS = 24 * 60 * 60 * 1000

const clave = (docenteId: string, materia: string) => `${PREFIJO}${docenteId}:${materia}`

export function almacenDeLaPestana(): AlmacenDeLaPestana | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

export function guardarArmado(almacen: AlmacenDeLaPestana | null, docenteId: string, materia: string, { temas, modo, cantidad, tipos }: Armado, ahora = Date.now()): void {
  try {
    almacen?.setItem(clave(docenteId, materia), JSON.stringify({ v: VERSION, en: ahora, temas, modo, cantidad, tipos }))
  } catch {
    // Sin lugar o bloqueado: se arma igual.
  }
}

/** `null` si no hay, está roto, es de otra versión o tiene más de un día. */
export function leerArmado(almacen: AlmacenDeLaPestana | null, docenteId: string, materia: string, ahora = Date.now()): Armado | null {
  try {
    const d = JSON.parse(almacen?.getItem(clave(docenteId, materia)) ?? 'null') as Record<string, unknown> | null
    if (!d || d.v !== VERSION || !(ahora - Number(d.en) <= VIGENCIA_MS)) return null
    const { temas, modo, cantidad, tipos } = d
    if (!Array.isArray(temas) || !temas.every((t) => typeof t === 'string')) return null
    if (modo !== 'teorico' && modo !== 'practico' && modo !== 'mixto') return null
    if (typeof cantidad !== 'number' || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_PREGUNTAS_POR_TAREA) return null
    if (!Array.isArray(tipos) || tipos.length === 0 || !tipos.every((t) => QUESTION_TYPE_OPTIONS.some((o) => o.value === t))) return null
    return { temas, modo, cantidad, tipos: tipos as QuestionType[] }
  } catch {
    return null
  }
}

function claves(almacen: AlmacenDeLaPestana | null, materia?: string): string[] {
  if (!almacen) return []
  try {
    return Array.from({ length: almacen.length }, (_, i) => almacen.key(i)).filter(
      (k): k is string => Boolean(k?.startsWith(PREFIJO)) && (materia === undefined || Boolean(k?.endsWith(`:${materia}`))),
    )
  } catch {
    return []
  }
}

/** Si hay algo que leer, sin saber todavía quién mira. */
export const hayArmado = (almacen: AlmacenDeLaPestana | null, materia: string): boolean => claves(almacen, materia).length > 0

/** Al llegar la primera pregunta (la de esa materia) o al cerrar sesión (todo). */
export function borrarArmados(almacen: AlmacenDeLaPestana | null, materia?: string): void {
  try {
    for (const k of claves(almacen, materia)) almacen!.removeItem(k)
  } catch {
    // Vence sola.
  }
}
