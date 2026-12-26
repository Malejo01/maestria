/**
 * AO3 · De dónde sale el estado de un tema.
 *
 * El estado («dominado», «flojo») se calcula con tareas y práctica mezcladas
 * (decisión de Mauro, 05/12): acá sólo se cuenta de dónde salieron los datos,
 * sin cambiar la regla (`estadoDeTema` en lib/alumnos-docente.ts).
 *
 *  - tarea: cada tarea DISTINTA (assignment_id) en la que el tema apareció,
 *    por más que se haya reintentado.
 *  - práctica: cada intento sin tarea (práctica libre o práctica extra).
 */

export interface OrigenDelTema {
  tareas: number
  practicas: number
  /** Los días (AAAA-MM-DD) en que hubo datos, sin repetir y de menor a mayor. */
  fechas: string[]
}

/** Hasta cuántos días se listan; con más, se dice primera y última. */
export const FECHAS_EN_LISTA = 3

/** Con menos respuestas que estas no se dice que un tema es flojo. */
export const MIN_ANSWERS_FOR_TOPIC_SIGNAL = 3

/** Umbral del grupo: por debajo, el tema es «flojo» (el mismo que usa el reporte del grupo). */
export const UMBRAL_TEMA_FLOJO_DEL_GRUPO = 0.6

const DIA = /^\d{4}-\d{2}-\d{2}$/

/** Arma el origen desde lo que devuelve la base; null si no hay nada que contar. */
export function armarOrigen(crudo: { tareas?: unknown; practicas?: unknown; fechas?: unknown }): OrigenDelTema | null {
  const tareas = Math.max(0, Number(crudo.tareas) || 0)
  const practicas = Math.max(0, Number(crudo.practicas) || 0)
  if (tareas + practicas === 0) return null
  const crudas = Array.isArray(crudo.fechas) ? crudo.fechas : []
  const fechas = [...new Set(crudas.map((f) => String(f).slice(0, 10)).filter((f) => DIA.test(f)))].sort()
  return { tareas, practicas, fechas }
}

export type FechasDelOrigen =
  | { tipo: 'ninguna' }
  | { tipo: 'lista'; fechas: string[] }
  | { tipo: 'rango'; primera: string; ultima: string }

/** Una fecha sola o la lista corta; con más días, la primera y la última. */
export function fechasDelOrigen(origen: OrigenDelTema): FechasDelOrigen {
  const { fechas } = origen
  if (fechas.length === 0) return { tipo: 'ninguna' }
  if (fechas.length <= FECHAS_EN_LISTA) return { tipo: 'lista', fechas }
  return { tipo: 'rango', primera: fechas[0], ultima: fechas[fechas.length - 1] }
}

/** Suma dos orígenes (para unir lo mismo leído en dos lugares). */
export function sumarOrigenes(a: OrigenDelTema, b: OrigenDelTema): OrigenDelTema {
  return {
    tareas: a.tareas + b.tareas,
    practicas: a.practicas + b.practicas,
    fechas: [...new Set([...a.fechas, ...b.fechas])].sort(),
  }
}
