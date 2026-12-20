/**
 * CG2 · Lo que el alumno deja marcado de lo que se leyó del programa, antes de crear la materia.
 * Función pura: no adivina qué renglón sobra, solo conserva nombres y orden de lo marcado.
 * Una unidad está marcada si lo está ella; sin ningún tema marcado una unidad con temas se cae sola.
 */
export interface UnidadLeida {
  name: string
  topics: { name: string }[]
}

export interface Seleccion {
  unidades: boolean[]
  temas: boolean[][]
}

export function seleccionInicial(unidades: UnidadLeida[]): Seleccion {
  return { unidades: unidades.map(() => true), temas: unidades.map((u) => u.topics.map(() => true)) }
}

export function alternarUnidad(s: Seleccion, i: number): Seleccion {
  const marcar = !s.unidades[i]
  return {
    unidades: s.unidades.map((v, k) => (k === i ? marcar : v)),
    temas: s.temas.map((fila, k) => (k === i ? fila.map(() => marcar) : fila)),
  }
}

export function alternarTema(s: Seleccion, i: number, j: number): Seleccion {
  const fila = s.temas[i].map((v, k) => (k === j ? !v : v))
  return {
    unidades: s.unidades.map((v, k) => (k === i ? fila.some(Boolean) : v)),
    temas: s.temas.map((f, k) => (k === i ? fila : f)),
  }
}

/** Solo lo marcado, en el orden original. Una unidad sin temas no viaja: no hay nada que practicar en ella. */
export function elegido(unidades: UnidadLeida[], s: Seleccion): UnidadLeida[] {
  return unidades
    .map((u, i) => ({ name: u.name, topics: u.topics.filter((_, j) => s.temas[i]?.[j]), marcada: s.unidades[i] }))
    .filter((u) => u.marcada && (u.topics.length > 0))
    .map(({ name, topics }) => ({ name, topics }))
}

export function cuenta(unidades: UnidadLeida[], s: Seleccion): { unidades: number; temas: number } {
  const e = elegido(unidades, s)
  return { unidades: e.length, temas: e.reduce((n, u) => n + u.topics.length, 0) }
}
