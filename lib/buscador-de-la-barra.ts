import { normalizar, buscar, etiquetasDe, hrefDeFicha, type AlumnoBuscable } from '@/lib/buscar-alumno'
import type { AccionDeAyuda, ArticuloDeAyuda } from '@/lib/como-hago'
import { BUSCADOR_DE_LA_BARRA as T } from '@/lib/textos'

/**
 * AT1 · «¿Qué querés hacer?»: la parte pura del buscador de la barra.
 *
 * Busca a la vez, mientras se escribe y sin tildes (`normalizar` de AN0), en cuatro
 * lugares: alumnos (por nombre), tareas, materias y la ayuda (las acciones del índice
 * cerrado de lib/como-hago.ts y sus artículos). Devuelve grupos para dibujar y una lista
 * plana para moverse con las flechas. La última fila de la lista es siempre «Preguntarle
 * a la ayuda»: manda la frase a «¿Cómo hago…?» (la IA de AN5) cuando nada coincide bien.
 *
 * Nada de acá toca la red ni el DOM.
 */

export type TipoDeResultado = 'alumno' | 'tarea' | 'materia' | 'accion' | 'articulo' | 'preguntar'
export type ClaveDeGrupo = 'alumnos' | 'tareas' | 'materias' | 'ayuda'

export interface Resultado {
  /** Estable para React y para `aria-activedescendant`. */
  clave: string
  tipo: TipoDeResultado
  titulo: string
  detalle: string
  /** A dónde lleva (alumno, tarea, materia, artículo). Una acción lleva a su ruta con el recorrido; «preguntar», a ninguna. */
  href: string | null
  /** El `id` del índice de acciones (sólo `accion`). */
  accionId?: string
  /** El texto a mandar a la IA (sólo `preguntar`). */
  pregunta?: string
}

export interface GrupoDeResultados {
  clave: ClaveDeGrupo
  titulo: string
  resultados: Resultado[]
}

export interface TareaBuscable {
  id: number
  titulo: string
  materia: string
}

export interface MateriaBuscable {
  id: number
  nombre: string
}

export interface DatosDelBuscador {
  alumnos: AlumnoBuscable[]
  tareas: TareaBuscable[]
  materias: MateriaBuscable[]
  acciones: readonly AccionDeAyuda[]
  articulos: readonly ArticuloDeAyuda[]
}

/** Cuántas filas como mucho por grupo: la lista tiene que entrar en una pantalla de celular. */
export const LIMITES = { alumnos: 5, tareas: 4, materias: 3, ayuda: 4 } as const

/** Lo mínimo que se escribe para buscar (después de normalizar). */
export const MINIMO_DE_LETRAS = 2

/** Palabras de relleno al hablar («cómo hago para mandar la tarea»): no ayudan a encontrar nada. */
const RELLENO = new Set([
  'a', 'al', 'como', 'con', 'cual', 'cuando', 'de', 'del', 'donde', 'el', 'en', 'es', 'esto', 'hago', 'hacer', 'la', 'las', 'lo', 'los',
  'mi', 'mis', 'me', 'o', 'para', 'por', 'que', 'se', 'si', 'su', 'sus', 'un', 'una', 'uno', 'y', 'yo', 'quiero', 'puedo', 'tengo', 'hay',
])

/** Las palabras que cuentan: sin tildes ni mayúsculas, sin relleno. */
export function palabrasDe(texto: string): string[] {
  return normalizar(texto)
    .split(' ')
    .filter((p) => p !== '' && !RELLENO.has(p))
}

/** ¿Hay algo para buscar? */
export function hayQueBuscar(texto: string): boolean {
  return normalizar(texto).length >= MINIMO_DE_LETRAS
}

/**
 * Cuánto coincide un texto con las palabras: null si alguna falta. Una palabra al comienzo de
 * una palabra del texto vale más que una en el medio (`tarea` en «tareas guardadas» > en «cuestionarios»).
 */
export function puntaje(haystack: string, palabras: readonly string[]): number | null {
  if (palabras.length === 0) return null
  const cuerpo = ` ${normalizar(haystack)}`
  let puntos = 0
  for (const palabra of palabras) {
    if (cuerpo.includes(` ${palabra}`)) puntos += 2
    else if (cuerpo.includes(palabra)) puntos += 1
    else return null
  }
  return puntos
}

function filtrarPorPuntaje<A>(items: readonly A[], palabras: readonly string[], textoDe: (a: A) => string): A[] {
  const con: { item: A; puntos: number; orden: number }[] = []
  items.forEach((item, orden) => {
    const puntos = puntaje(textoDe(item), palabras)
    if (puntos !== null) con.push({ item, puntos, orden })
  })
  return con.sort((a, b) => b.puntos - a.puntos || a.orden - b.orden).map((c) => c.item)
}

export function resultadosDeAlumnos(alumnos: AlumnoBuscable[], texto: string): Resultado[] {
  const abribles = alumnos.filter((a) => hrefDeFicha(a) !== null)
  return buscar(abribles, texto).map((alumno) => {
    const etiquetas = etiquetasDe(alumno)
    return {
      clave: `alumno-${alumno.clave}`,
      tipo: 'alumno' as const,
      titulo: alumno.nombre,
      detalle: [alumno.pendiente ? T.detalle.pendiente : null, ...etiquetas].filter(Boolean).join(' · ') || T.detalle.alumno,
      href: hrefDeFicha(alumno),
    }
  })
}

export function resultadosDeTareas(tareas: readonly TareaBuscable[], texto: string): Resultado[] {
  const palabras = palabrasDe(texto)
  return filtrarPorPuntaje(tareas, palabras, (t) => `${t.titulo} ${t.materia}`).map((t) => ({
    clave: `tarea-${t.id}`,
    tipo: 'tarea' as const,
    titulo: t.titulo,
    detalle: T.detalle.tarea(t.materia),
    href: '/teacher?seccion=tareas',
  }))
}

export function resultadosDeMaterias(materias: readonly MateriaBuscable[], texto: string): Resultado[] {
  const palabras = palabrasDe(texto)
  return filtrarPorPuntaje(materias, palabras, (m) => m.nombre).map((m) => ({
    clave: `materia-${m.id}`,
    tipo: 'materia' as const,
    titulo: m.nombre,
    detalle: T.detalle.materia,
    href: '/teacher?seccion=materias',
  }))
}

/** Acciones del índice (por título, sinónimos y botón) y artículos (por título y resumen). */
export function resultadosDeAyuda(acciones: readonly AccionDeAyuda[], articulos: readonly ArticuloDeAyuda[], texto: string): Resultado[] {
  const palabras = palabrasDe(texto)
  const deAcciones = filtrarPorPuntaje(acciones, palabras, (a) => `${a.titulo} ${a.sinonimos.join(' ')} ${a.boton}`).map((a) => ({
    clave: `accion-${a.id}`,
    tipo: 'accion' as const,
    titulo: a.titulo,
    detalle: T.detalle.accion,
    href: a.ruta,
    accionId: a.id,
  }))
  const deArticulos = filtrarPorPuntaje(articulos, palabras, (a) => `${a.titulo} ${a.resumen}`).map((a) => ({
    clave: `articulo-${a.slug}`,
    tipo: 'articulo' as const,
    titulo: a.titulo,
    detalle: T.detalle.articulo,
    href: `/ayuda/${a.slug}`,
  }))
  return [...deAcciones, ...deArticulos]
}

export interface Lista {
  grupos: GrupoDeResultados[]
  /** Todas las filas en el orden en que se ven; la última es «Preguntarle a la ayuda» (si hay algo escrito). */
  filas: Resultado[]
}

const VACIA: Lista = { grupos: [], filas: [] }

/** El texto que se manda a la IA: la frase tal cual, en una sola línea. */
export function preguntaDe(texto: string): string {
  return texto.replace(/\s+/g, ' ').trim()
}

export function armarLista(datos: DatosDelBuscador, texto: string): Lista {
  if (!hayQueBuscar(texto)) return VACIA
  const candidatos: GrupoDeResultados[] = [
    { clave: 'alumnos', titulo: T.grupos.alumnos, resultados: resultadosDeAlumnos(datos.alumnos, texto).slice(0, LIMITES.alumnos) },
    { clave: 'tareas', titulo: T.grupos.tareas, resultados: resultadosDeTareas(datos.tareas, texto).slice(0, LIMITES.tareas) },
    { clave: 'materias', titulo: T.grupos.materias, resultados: resultadosDeMaterias(datos.materias, texto).slice(0, LIMITES.materias) },
    { clave: 'ayuda', titulo: T.grupos.ayuda, resultados: resultadosDeAyuda(datos.acciones, datos.articulos, texto).slice(0, LIMITES.ayuda) },
  ]
  const grupos = candidatos.filter((g) => g.resultados.length > 0)
  const pregunta = preguntaDe(texto)
  const preguntar: Resultado = {
    clave: 'preguntar',
    tipo: 'preguntar',
    titulo: T.preguntar(pregunta),
    detalle: T.preguntarDetalle,
    href: null,
    pregunta,
  }
  return { grupos, filas: [...grupos.flatMap((g) => g.resultados), preguntar] }
}

/** Cuántos resultados hay, sin contar «Preguntarle a la ayuda». */
export function cuantosResultados(lista: Lista): number {
  return lista.filas.filter((f) => f.tipo !== 'preguntar').length
}

/** El renglón de «activo» después de una flecha, dando la vuelta en los extremos. `-1` es «ninguno». */
export function moverActivo(actual: number, paso: 1 | -1, total: number): number {
  if (total <= 0) return -1
  if (actual < 0) return paso === 1 ? 0 : total - 1
  return (actual + paso + total) % total
}

/**
 * Qué abre Enter: lo marcado con las flechas; sin marcar, el único resultado si hay uno solo
 * (sin contar «preguntar»), o «Preguntarle a la ayuda» si no hay ninguno.
 */
export function elegidoConEnter(lista: Lista, activo: number): Resultado | null {
  if (activo >= 0 && activo < lista.filas.length) return lista.filas[activo]
  const reales = lista.filas.filter((f) => f.tipo !== 'preguntar')
  if (reales.length === 1) return reales[0]
  if (reales.length === 0) return lista.filas.find((f) => f.tipo === 'preguntar') ?? null
  return null
}

/**
 * ¿Es esta tecla el atajo «/»? Sólo si la persona no está escribiendo en otro campo ni apretando
 * Ctrl, Alt o Cmd.
 */
export function esAtajoDeBusqueda(evento: { key: string; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean }, escribiendoEnUnCampo: boolean): boolean {
  return evento.key === '/' && !evento.ctrlKey && !evento.altKey && !evento.metaKey && !escribiendoEnUnCampo
}
