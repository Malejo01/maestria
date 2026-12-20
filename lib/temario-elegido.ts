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

export type EstadoDeUnidad = 'todo' | 'algo' | 'nada'

/** CG7b · «algo» es la casilla indeterminada: la unidad tiene temas marcados y desmarcados. Sin temas, manda la propia unidad. */
export function estadoDeUnidad(s: Seleccion, i: number): EstadoDeUnidad {
  const fila = s.temas[i] ?? []
  if (fila.length === 0) return s.unidades[i] ? 'todo' : 'nada'
  const marcados = fila.filter(Boolean).length
  return marcados === 0 ? 'nada' : marcados === fila.length ? 'todo' : 'algo'
}

/** Desde «todo» desmarca todo; desde «algo» o «nada» marca todo (lo que espera quien ve una casilla indeterminada). */
export function alternarUnidad(s: Seleccion, i: number): Seleccion {
  const marcar = estadoDeUnidad(s, i) !== 'todo'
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

/** CG7b · Sobre los 30 temas la lista tiene alto máximo y el contador queda pegado abajo. */
export const TEMAS_PARA_LISTA_ACOTADA = 30

export function listaAcotada(unidades: UnidadLeida[]): boolean {
  return unidades.reduce((n, u) => n + u.topics.length, 0) > TEMAS_PARA_LISTA_ACOTADA
}

/**
 * CG7b · Un nombre de archivo que empieza con «programa» (sin tildes ni mayúsculas) no dice de qué materia es:
 * no se prellena el nombre. Un título leído del programa, si existe, sí vale.
 */
export function esNombreGenericoDePrograma(archivo: string): boolean {
  const base = archivo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
  return base.startsWith('programa')
}

/** CG7b · Con 0 temas y sin fecha, una sola explicación: la primera que falta (programa, temas, fecha). */
export function primeraQueFalta(e: { leido: boolean; sinTemas: boolean; conFecha: boolean }): 'programa' | 'temas' | 'fecha' | null {
  if (!e.leido) return 'programa'
  if (e.sinTemas) return 'temas'
  if (!e.conFecha) return 'fecha'
  return null
}
