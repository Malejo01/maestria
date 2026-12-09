/**
 * BI2 · El progreso del alumno que se prepara solo (puro): nivel por tema,
 * agrupado por unidad, y qué cambió después de una práctica.
 *
 * MAPEO de `estadoPorTema` (lib/autodidacta.ts) a lo que ve el alumno:
 *   sabido     (>= 70 % con al menos 2 respuestas)  -> Bien
 *   reforzar   con la mitad o más de aciertos        -> Regular
 *   reforzar   con menos de la mitad                 -> Flojo
 *   sin_datos  (sin respuestas, o 1 sola acertada)   -> Sin datos
 * «Reforzar» ya es lo que decide el plan; Regular y Flojo sólo distinguen
 * cuánto le falta. Nada se muestra como nota ni como porcentaje.
 */
import type { EstadoDelTema } from '@/lib/autodidacta'

export type NivelDeTema = 'bien' | 'regular' | 'flojo' | 'sin_datos'

export interface EstadoConConteo {
  tema: string
  estado: EstadoDelTema
  correctas: number
  total: number
}

/** Desde esta proporción de aciertos, un tema a reforzar es Regular y no Flojo. */
export const UMBRAL_REGULAR = 0.5
/** Las respuestas que hacen falta para decir cómo va un tema (las mismas que pide «sabido»). */
export const RESPUESTAS_PARA_TENER_DATO = 2

export function nivelDelTema(e: Pick<EstadoConConteo, 'estado' | 'correctas' | 'total'>): NivelDeTema {
  if (e.estado === 'sabido') return 'bien'
  if (e.estado === 'sin_datos') return 'sin_datos'
  return e.total > 0 && e.correctas / e.total >= UMBRAL_REGULAR ? 'regular' : 'flojo'
}

/** Cuántas respuestas le faltan a un tema sin datos para saber cómo va; 0 en los demás. */
export function respuestasQueFaltan(e: Pick<EstadoConConteo, 'estado' | 'total'>): number {
  return e.estado === 'sin_datos' ? Math.max(0, RESPUESTAS_PARA_TENER_DATO - e.total) : 0
}

export interface TemaConProgreso {
  tema: string
  nivel: NivelDeTema
  /** De 0 a 1: la parte de la barra que se llena (aciertos sobre respuestas). */
  proporcion: number
  faltan: number
}

export interface ResumenDeUnidad {
  bien: number
  regular: number
  flojo: number
  sinDatos: number
  total: number
}

export interface UnidadConProgreso {
  id: string
  nombre: string
  temas: TemaConProgreso[]
  resumen: ResumenDeUnidad
}

export function progresoPorUnidad(
  unidades: readonly { id: string; name: string; topics: readonly { name: string }[] }[],
  estados: readonly EstadoConConteo[],
): UnidadConProgreso[] {
  const porTema = new Map(estados.map((e) => [e.tema, e]))
  return unidades.map((u) => {
    const temas = u.topics.map((t): TemaConProgreso => {
      const e = porTema.get(t.name) ?? { tema: t.name, estado: 'sin_datos' as const, correctas: 0, total: 0 }
      return { tema: t.name, nivel: nivelDelTema(e), proporcion: e.total > 0 ? e.correctas / e.total : 0, faltan: respuestasQueFaltan(e) }
    })
    const cuenta = (n: NivelDeTema) => temas.filter((t) => t.nivel === n).length
    return { id: u.id, nombre: u.name, temas, resumen: { bien: cuenta('bien'), regular: cuenta('regular'), flojo: cuenta('flojo'), sinDatos: cuenta('sin_datos'), total: temas.length } }
  })
}

/** Una foto del nivel de cada tema, para comparar antes y después de practicar. */
export type FotoDeNiveles = Record<string, NivelDeTema>

export function fotoDeNiveles(estados: readonly EstadoConConteo[]): FotoDeNiveles {
  return Object.fromEntries(estados.map((e) => [e.tema, nivelDelTema(e)]))
}

export interface CambioDeTema {
  tema: string
  de: NivelDeTema
  a: NivelDeTema
  /** true si subió (o pasó de no tener datos a tenerlos); false si bajó. */
  mejoro: boolean
}

const ORDEN: Record<NivelDeTema, number> = { sin_datos: 0, flojo: 1, regular: 2, bien: 3 }

/** Los temas que cambiaron de nivel entre antes y después. Sin foto de antes, nada. */
export function queCambio(antes: FotoDeNiveles | null, despues: FotoDeNiveles): CambioDeTema[] {
  if (!antes) return []
  const cambios: CambioDeTema[] = []
  for (const [tema, a] of Object.entries(despues)) {
    const de = antes[tema]
    if (!de || de === a) continue
    // Pasar de Sin datos a Flojo no es una mejora: es que ya sabemos que le cuesta.
    cambios.push({ tema, de, a, mejoro: de === 'sin_datos' ? a !== 'flojo' : ORDEN[a] > ORDEN[de] })
  }
  return cambios
}

/** Lo que se guarda al empezar una práctica: los niveles y cuántos resultados tenía la materia. */
export interface FotoGuardada {
  niveles: FotoDeNiveles
  resultados: number
}

/** Qué cambió al volver; null si no hay un resultado nuevo (práctica que no se hizo o no se terminó). */
export function cambiosDeLaPractica(foto: FotoGuardada | null, despues: FotoDeNiveles, resultadosAhora: number): CambioDeTema[] | null {
  if (!foto || resultadosAhora <= foto.resultados) return null
  return queCambio(foto.niveles, despues)
}

interface Almacen {
  getItem(k: string): string | null
  setItem(k: string, v: string): void
  removeItem(k: string): void
}

const clave = (materiaId: number) => `maestria-autodidacta-foto-${materiaId}`

export function guardarFoto(almacen: Almacen | null, materiaId: number, foto: FotoGuardada): void {
  try {
    almacen?.setItem(clave(materiaId), JSON.stringify(foto))
  } catch {
    // Sin almacenamiento, simplemente no hay «qué cambió».
  }
}

/** Lee la foto y la borra: se compara una sola vez, al volver. */
export function leerFoto(almacen: Almacen | null, materiaId: number): FotoGuardada | null {
  if (!almacen) return null
  try {
    const crudo = almacen.getItem(clave(materiaId))
    almacen.removeItem(clave(materiaId))
    if (!crudo) return null
    const f = JSON.parse(crudo)
    return f && typeof f.niveles === 'object' && f.niveles && typeof f.resultados === 'number' ? (f as FotoGuardada) : null
  } catch {
    return null
  }
}

/**
 * BI7d · «Lo que tenés que reforzar»: sólo los temas que las barras marcan
 * Flojo (el mismo estado y los mismos niveles que `ProgresoPorUnidad`). Los
 * Regular se ven en su barra y se practican desde su unidad.
 */
export function temasAReforzar(estados: readonly EstadoConConteo[]): string[] {
  return estados.filter((e) => nivelDelTema(e) === 'flojo').map((e) => e.tema)
}

/**
 * BI7d · Cuántos temas quedaron fuera del diagnóstico (el que recorta a los
 * primeros `limite`) y siguen sin datos.
 */
export function temasSinEvaluar(temas: readonly string[], estados: readonly EstadoConConteo[], limite: number): number {
  const porTema = new Map(estados.map((e) => [e.tema, e]))
  return temas.slice(limite).filter((t) => {
    const e = porTema.get(t)
    return !e || nivelDelTema(e) === 'sin_datos'
  }).length
}

/**
 * LS22 · Cuántos de los temas que el diagnóstico sí recorrió (los primeros
 * `limite`) siguen «Sin datos» porque tienen pocas respuestas
 * (menos de `RESPUESTAS_PARA_TENER_DATO`). Es la otra mitad de `temasSinEvaluar`.
 */
export function temasConPocasRespuestas(temas: readonly string[], estados: readonly EstadoConConteo[], limite: number): number {
  const porTema = new Map(estados.map((e) => [e.tema, e]))
  return temas.slice(0, limite).filter((t) => {
    const e = porTema.get(t)
    return !e || nivelDelTema(e) === 'sin_datos'
  }).length
}
