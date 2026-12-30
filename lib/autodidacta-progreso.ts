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

/**
 * P3-17 (C299) · El resumen de toda la materia: la suma de lo que ya cuenta `progresoPorUnidad` sobre los temas actuales de
 * las unidades. Es la misma cuenta que el detalle por unidad (no hay dos), así que la suma por unidad es igual a esta cifra.
 * «Sin datos» es el nivel «Sin datos»: lo que la página cuenta aparte como `temasSinEvaluar` + `temasConPocasRespuestas`.
 * Un tema con el mismo nombre en dos unidades cuenta dos veces, igual que en cada unidad.
 */
export function resumenDeLaMateria(
  unidades: readonly { id: string; name: string; topics: readonly { name: string }[] }[],
  estados: readonly EstadoConConteo[],
): ResumenDeUnidad {
  return progresoPorUnidad(unidades, estados).reduce<ResumenDeUnidad>(
    (suma, u) => ({
      bien: suma.bien + u.resumen.bien,
      regular: suma.regular + u.resumen.regular,
      flojo: suma.flojo + u.resumen.flojo,
      sinDatos: suma.sinDatos + u.resumen.sinDatos,
      total: suma.total + u.resumen.total,
    }),
    { bien: 0, regular: 0, flojo: 0, sinDatos: 0, total: 0 },
  )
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
/** BK5b · Qué se practicó: el mensaje de progreso no sugiere un simulacro después de uno. */
export type TipoDePractica = 'practica' | 'simulacro' | 'trabajo'

export interface FotoGuardada {
  niveles: FotoDeNiveles
  resultados: number
  tipo?: TipoDePractica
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

/** El mismo validador para `verFoto` y `leerFoto`: lo guardado tiene que tener la forma de una foto. */
function fotoValida(crudo: string | null): FotoGuardada | null {
  if (!crudo) return null
  try {
    const f = JSON.parse(crudo)
    return f && typeof f.niveles === 'object' && f.niveles && typeof f.resultados === 'number' ? (f as FotoGuardada) : null
  } catch {
    return null
  }
}

/** BK4 · Lee la foto SIN borrarla: la pantalla de resultados la mira y, al volver a la materia, BI2 la compara de nuevo. */
export function verFoto(almacen: Almacen | null, materiaId: number): FotoGuardada | null {
  if (!almacen) return null
  try {
    return fotoValida(almacen.getItem(clave(materiaId)))
  } catch {
    return null
  }
}

/** Lee la foto y la borra: se compara una sola vez, al volver. */
export function leerFoto(almacen: Almacen | null, materiaId: number): FotoGuardada | null {
  if (!almacen) return null
  try {
    const crudo = almacen.getItem(clave(materiaId))
    almacen.removeItem(clave(materiaId))
    return fotoValida(crudo)
  } catch {
    return null
  }
}

/**
 * BI7d · «Lo que tenés que reforzar»: sólo los temas que las barras marcan
 * Flojo (el mismo estado y los mismos niveles que `ProgresoPorUnidad`). Los
 * Regular se ven en su barra y se practican desde su unidad.
 * ux84: primero el que peor viene (aciertos sobre respuestas). Es el único orden: lo usan «Para reforzar» y el mensaje del final.
 */
export function temasAReforzar(estados: readonly EstadoConConteo[]): string[] {
  const proporcion = (e: EstadoConConteo) => (e.total > 0 ? e.correctas / e.total : 0)
  return estados.filter((e) => nivelDelTema(e) === 'flojo').sort((a, b) => proporcion(a) - proporcion(b)).map((e) => e.tema)
}

/**
 * BI7d · Cuántos temas siguen sin ninguna respuesta (sin fila o con `total === 0`). CD7: se cuenta por datos reales y no por
 * si el tema entró en el diagnóstico: el diagnóstico reparte los temas por todo el programa y los alumnos que lo hicieron
 * con los primeros 20 también quedan bien contados.
 */
export function temasSinEvaluar(temas: readonly string[], estados: readonly EstadoConConteo[]): number {
  const porTema = new Map(estados.map((e) => [e.tema, e]))
  return temas.filter((t) => {
    const e = porTema.get(t)
    return !e || (e.estado === 'sin_datos' && e.total === 0)
  }).length
}

/**
 * LS22 · Cuántos temas siguen «Sin datos» aunque tienen alguna respuesta (`total > 0`, pero menos de
 * `RESPUESTAS_PARA_TENER_DATO`). Es la otra mitad de `temasSinEvaluar`.
 */
export function temasConPocasRespuestas(temas: readonly string[], estados: readonly EstadoConConteo[]): number {
  const porTema = new Map(estados.map((e) => [e.tema, e]))
  return temas.filter((t) => {
    const e = porTema.get(t)
    return e !== undefined && e.estado === 'sin_datos' && e.total > 0
  }).length
}

/**
 * BK4 · Mensaje de progreso después de una práctica, un simulacro o un trabajo práctico (puro).
 * Motiva sin mentir: sólo dice que algo subió si subió, no compara en la primera práctica y no
 * usa racha, porcentaje ni nota.
 */
export type SituacionDeProgreso = 'primera' | 'subio' | 'bajo' | 'mixto' | 'igual'

export type PasoSiguiente =
  | { tipo: 'practicar'; tema: string }
  | { tipo: 'simulacro' }
  | { tipo: 'plan' }

export interface MensajeDeProgreso {
  situacion: SituacionDeProgreso
  /** Temas que subieron de nivel (incluye los que pasaron de Sin datos a Regular o Bien). */
  subieron: { tema: string; a: NivelDeTema }[]
  /** Temas que bajaron de nivel (nunca los que recién se midieron). */
  bajaron: string[]
  /** Los temas que siguen en Flojo. */
  flojos: string[]
  paso: PasoSiguiente
}

/** Con el examen a esta cantidad de días o menos, lo que conviene es el simulacro. */
export const DIAS_PARA_EL_SIMULACRO = 7

export function mensajeDeProgreso(entrada: {
  /** Los niveles de antes de la práctica; null si no hay foto. */
  antes: FotoDeNiveles | null
  /** Cuántos resultados tenía la materia antes de esta práctica (`FotoGuardada.resultados`). 0 = es la primera. */
  resultadosAntes: number
  despues: FotoDeNiveles
  /** Días hasta el examen; null si no hay fecha. */
  diasAlExamen: number | null
  /** BK5b: lo que se acaba de hacer; después de un simulacro no se sugiere otro. */
  tipo?: TipoDePractica
  /**
   * BK5b: los conteos de hoy. Con ellos, un tema con menos de `RESPUESTAS_PARA_TENER_DATO` respuestas no cuenta como
   * que subió ni que bajó (no hay dato para decir un nivel), y los flojos salen del más flojo al menos flojo.
   */
  estados?: readonly EstadoConConteo[]
}): MensajeDeProgreso {
  const { antes, resultadosAntes, despues, diasAlExamen, tipo, estados } = entrada
  const conteo = new Map((estados ?? []).map((e) => [e.tema, e]))
  const flojos = estados ? temasAReforzar(estados) : Object.entries(despues).filter(([, n]) => n === 'flojo').map(([t]) => t)
  const conDato = (tema: string) => !estados || (conteo.get(tema)?.total ?? 0) >= RESPUESTAS_PARA_TENER_DATO
  const paso: PasoSiguiente =
    tipo !== 'simulacro' && diasAlExamen !== null && diasAlExamen >= 0 && diasAlExamen <= DIAS_PARA_EL_SIMULACRO
      ? { tipo: 'simulacro' }
      : flojos.length > 0
        ? { tipo: 'practicar', tema: flojos[0] }
        : { tipo: 'plan' }

  // Primera práctica: la materia no tenía ningún resultado, así que no hay con qué comparar. Se decide por la cantidad
  // de resultados y no por los niveles: «Sin datos» también es «menos de 2 respuestas en ese tema».
  if (antes === null || resultadosAntes <= 0) return { situacion: 'primera', subieron: [], bajaron: [], flojos, paso }

  const cambios = queCambio(antes, despues)
  const subieron = cambios.filter((c) => c.mejoro && conDato(c.tema)).map((c) => ({ tema: c.tema, a: c.a }))
  // Pasar de Sin datos a Flojo no es haber bajado: es que recién se midió.
  const bajaron = cambios.filter((c) => !c.mejoro && c.de !== 'sin_datos' && conDato(c.tema)).map((c) => c.tema)
  const situacion: SituacionDeProgreso = subieron.length > 0 && bajaron.length > 0 ? 'mixto' : subieron.length > 0 ? 'subio' : bajaron.length > 0 ? 'bajo' : 'igual'
  return { situacion, subieron, bajaron, flojos, paso }
}

/** BK4 · A dónde lleva el botón del mensaje: el tema a practicar (la materia lo arma al abrir), el simulacro o el plan. */
export function destinoDelPaso(materiaId: number, paso: PasoSiguiente): string {
  const base = `/autodidacta/${materiaId}`
  if (paso.tipo === 'practicar') return `${base}?practicar=${encodeURIComponent(paso.tema)}`
  if (paso.tipo === 'simulacro') return `${base}#simulacro`
  return base
}

/**
 * P3-18 · Copia compacta de la foto en una cookie: a la materia se vuelve con una carga completa y el servidor no ve
 * sessionStorage, así que «Qué cambió» aparecía después de pintar y empujaba todo. Va `resultados.firma.niveles` (un
 * dígito por tema, sin nombres). `Path=/` para poder borrarlas al cerrar sesión desde cualquier pantalla; duran un día.
 * sessionStorage, cuando tiene la foto, manda en el navegador.
 */
const PREFIJO_DE_COOKIE = 'maestria_foto_'
export const nombreDeCookieDeFoto = (materiaId: number) => `${PREFIJO_DE_COOKIE}${materiaId}`
const NIVEL_POR_DIGITO: readonly NivelDeTema[] = ['sin_datos', 'flojo', 'regular', 'bien']
/** Los dígitos van en el orden de los temas: la firma dice si siguen siendo los mismos. */
function firmaDeTemas(temas: readonly string[]): string {
  let h = 2166136261
  for (const c of JSON.stringify(temas)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0).toString(36)
}
/** Lo que se usa de `document`. */
type DocumentoConCookies = { cookie: string; location?: { protocol: string } | null }
const atributosDeFoto = (documento: DocumentoConCookies, segundos: number) =>
  `Path=/; Max-Age=${segundos}; SameSite=Lax${documento.location?.protocol === 'https:' ? '; Secure' : ''}`

export function escribirFotoEnCookie(documento: DocumentoConCookies | null, materiaId: number, foto: FotoGuardada): void {
  if (!documento) return
  const temas = Object.keys(foto.niveles)
  const digitos = temas.map((t) => NIVEL_POR_DIGITO.indexOf(foto.niveles[t])).join('')
  documento.cookie = `${nombreDeCookieDeFoto(materiaId)}=${foto.resultados}.${firmaDeTemas(temas)}.${digitos}; ${atributosDeFoto(documento, 86400)}`
}

export function borrarFotoDeCookie(documento: DocumentoConCookies | null, materiaId: number): void {
  if (documento) documento.cookie = `${nombreDeCookieDeFoto(materiaId)}=; ${atributosDeFoto(documento, 0)}`
}

/** Las de todas las materias (cerrar sesión, «No soy…»): no queda el progreso de una persona para la siguiente. */
export function borrarFotosDeCookie(documento: DocumentoConCookies | null): void {
  for (const par of documento?.cookie.split('; ') ?? []) {
    const nombre = par.split('=')[0]
    if (documento && nombre.startsWith(PREFIJO_DE_COOKIE)) documento.cookie = `${nombre}=; ${atributosDeFoto(documento, 0)}`
  }
}

/** La foto guardada en la cookie, leída contra los temas de ahora; null si no sirve. */
export function fotoDeCookie(valor: string | undefined, ahora: FotoDeNiveles): FotoGuardada | null {
  const partes = /^(\d+)\.([0-9a-z]+)\.([0-3]*)$/.exec(valor ?? '')
  if (!partes) return null
  const [, resultados, firma, digitos] = partes
  const temas = Object.keys(ahora)
  if (digitos.length !== temas.length || firma !== firmaDeTemas(temas)) return null
  return { resultados: Number(resultados), niveles: Object.fromEntries(temas.map((t, i) => [t, NIVEL_POR_DIGITO[Number(digitos[i])]])) }
}
