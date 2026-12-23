import { normalizar, buscar, esParticular, hrefDeFicha, type AlumnoBuscable } from '@/lib/buscar-alumno'
import type { AccionDeAyuda, ArticuloDeAyuda } from '@/lib/como-hago'
import { RUTA_COMO_DAS_CLASES } from '@/lib/navegacion'
import { BUSCADOR_DE_LA_BARRA as T, BUSCAR_ALUMNO } from '@/lib/textos'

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

export type TipoDeResultado = 'alumno' | 'tarea' | 'materia' | 'accion' | 'articulo' | 'pagina' | 'ver-todos' | 'preguntar'
export type ClaveDeGrupo = 'alumnos' | 'tareas' | 'materias' | 'ayuda' | 'paginas'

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
export const LIMITES = { alumnos: 5, tareas: 4, materias: 3, ayuda: 4, paginas: 3 } as const

/** A dónde lleva «Ver los N alumnos»: la lista de Alumnos (el buscador de AN0 no recibe texto por la dirección). */
export const RUTA_DE_ALUMNOS = '/teacher?seccion=alumnos&vista=alumnos'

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

/** EQB39.3 · Quien recién llega pregunta en primera persona («cómo creo…»); el índice de la ayuda está en infinitivo. */
const EN_INFINITIVO: Record<string, string> = {
  agrego: 'agregar', armo: 'armar', borro: 'borrar', cargo: 'cargar', corrijo: 'corregir', creo: 'crear', descargo: 'descargar',
  imprimo: 'imprimir', mando: 'mandar', paso: 'pasar', quito: 'quitar', saco: 'sacar', subo: 'subir', sumo: 'sumar', veo: 'ver',
}

/** Una palabra buscada, o las formas que valen por ella. */
type Palabra = string | readonly string[]

/**
 * Las palabras para buscar en la ayuda y las páginas (no en alumnos ni tareas, que son nombres).
 * EQB40.3 · Vale la forma escrita o su infinitivo: «paso» encuentra «pasar el link» y también «paso a paso».
 */
function palabrasDeAyuda(texto: string): Palabra[] {
  return palabrasDe(texto).map((p) => (EN_INFINITIVO[p] ? [p, EN_INFINITIVO[p]] : p))
}

/** ¿Hay algo para buscar? */
export function hayQueBuscar(texto: string): boolean {
  return normalizar(texto).length >= MINIMO_DE_LETRAS
}

/**
 * Cuánto coincide un texto con las palabras: null si alguna falta. Una palabra al comienzo de
 * una palabra del texto vale más que una en el medio (`tarea` en «tareas guardadas» > en «cuestionarios»).
 */
export function puntaje(haystack: string, palabras: readonly Palabra[]): number | null {
  if (palabras.length === 0) return null
  const cuerpo = ` ${normalizar(haystack)}`
  let puntos = 0
  for (const palabra of palabras) {
    const formas = typeof palabra === 'string' ? [palabra] : palabra
    if (formas.some((f) => cuerpo.includes(` ${f}`))) puntos += 2
    else if (formas.some((f) => cuerpo.includes(f))) puntos += 1
    else return null
  }
  return puntos
}

function filtrarPorPuntaje<A>(items: readonly A[], palabras: readonly Palabra[], textoDe: (a: A) => string): A[] {
  const con: { item: A; puntos: number; orden: number }[] = []
  items.forEach((item, orden) => {
    const puntos = puntaje(textoDe(item), palabras)
    if (puntos !== null) con.push({ item, puntos, orden })
  })
  return con.sort((a, b) => b.puntos - a.puntos || a.orden - b.orden).map((c) => c.item)
}

/**
 * AT6a · El orden de las acciones y las páginas: primero las que dicen lo buscado en el título, después las
 * que lo dicen en una sola frase de sus sinónimos, al final las que lo reparten entre título, sinónimos y botón.
 * Dentro de cada grupo, por puntaje y después por el orden del índice.
 */
function filtrarPorTier<A>(items: readonly A[], palabras: readonly Palabra[], titulo: (a: A) => string, sinonimos: (a: A) => readonly string[], resto: (a: A) => string): A[] {
  const con: { item: A; tier: number; puntos: number; orden: number }[] = []
  items.forEach((item, orden) => {
    const enTitulo = puntaje(titulo(item), palabras)
    if (enTitulo !== null) return con.push({ item, tier: 3, puntos: enTitulo, orden })
    const enFrase = sinonimos(item)
      .map((f) => puntaje(f, palabras))
      .reduce<number | null>((mejor, p) => (p !== null && (mejor === null || p > mejor) ? p : mejor), null)
    if (enFrase !== null) return con.push({ item, tier: 2, puntos: enFrase, orden })
    const junto = puntaje(`${titulo(item)} ${sinonimos(item).join(' ')} ${resto(item)}`, palabras)
    if (junto !== null) con.push({ item, tier: 1, puntos: junto, orden })
  })
  return con.sort((a, b) => b.tier - a.tier || b.puntos - a.puntos || a.orden - b.orden).map((c) => c.item)
}

/** Lo que dice la fila de un alumno: «Particular» y los nombres de sus grupos (sin repetir la materia). */
export function etiquetasDelAlumno(alumno: AlumnoBuscable): string[] {
  const etiquetas: string[] = []
  if (esParticular(alumno)) etiquetas.push(BUSCAR_ALUMNO.particular)
  const vistos = new Set<number>()
  for (const p of alumno.pertenencias ?? []) {
    if (p.particular || vistos.has(p.grupoId)) continue
    vistos.add(p.grupoId)
    etiquetas.push(p.grupo)
  }
  return etiquetas
}

export function resultadosDeAlumnos(alumnos: AlumnoBuscable[], texto: string): Resultado[] {
  const abribles = alumnos.filter((a) => hrefDeFicha(a) !== null)
  return buscar(abribles, texto).map((alumno) => {
    const etiquetas = etiquetasDelAlumno(alumno)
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
  const palabras = palabrasDeAyuda(texto)
  // BD12 · Una guía con el mismo título que una acción (normalizado) no es otro resultado suelto: va justo debajo de la acción
  // como «<título> · Leer la guía» (una opción más del listbox, sin controles anidados) y no se repite entre las guías.
  const guiaPorTitulo = new Map(articulos.map((g) => [normalizar(g.titulo), g]))
  const titulosDeAcciones = new Set(acciones.map((a) => normalizar(a.titulo)))
  const deAcciones = filtrarPorTier(acciones, palabras, (a) => a.titulo, (a) => a.sinonimos, (a) => a.boton).flatMap((a): Resultado[] => {
    const accion: Resultado = {
      clave: `accion-${a.id}`,
      tipo: 'accion',
      titulo: a.titulo,
      detalle: T.detalle.accion,
      href: a.ruta,
      accionId: a.id,
    }
    const guia = guiaPorTitulo.get(normalizar(a.titulo))
    if (!guia) return [accion]
    return [accion, { clave: `articulo-${guia.slug}`, tipo: 'articulo', titulo: `${a.titulo} · ${T.detalle.leerGuia}`, detalle: T.detalle.articulo, href: `/ayuda/${guia.slug}` }]
  })
  const deArticulos = filtrarPorPuntaje(
    articulos.filter((g) => !titulosDeAcciones.has(normalizar(g.titulo))),
    palabras,
    (a) => `${a.titulo} ${a.resumen}`,
  ).map((a) => ({
    clave: `articulo-${a.slug}`,
    tipo: 'articulo' as const,
    titulo: a.titulo,
    detalle: T.detalle.articulo,
    href: `/ayuda/${a.slug}`,
  }))
  return [...deAcciones, ...deArticulos]
}

/** Las páginas fijas que se pueden abrir desde el buscador (AT6a). */
export const PAGINAS: readonly { clave: string; titulo: string; href: string; sinonimos: readonly string[] }[] = [
  { clave: 'cuenta', titulo: T.paginas.cuenta, href: '/cuenta', sinonimos: ['cuenta', 'perfil', 'datos', 'mis datos', 'mi perfil'] },
  { clave: 'como-das-clases', titulo: T.paginas.comoDasClases, href: RUTA_COMO_DAS_CLASES, sinonimos: ['particular', 'particulares', 'curso', 'cursos', 'modalidad', 'cómo doy clases'] },
  { clave: 'mails', titulo: T.paginas.mails, href: '/cuenta/avisos', sinonimos: ['avisos', 'mails', 'mail', 'notificaciones', 'correo', 'correos', 'emails'] },
  { clave: 'novedades', titulo: T.paginas.novedades, href: '/novedades', sinonimos: ['novedades', 'qué hay de nuevo', 'lo nuevo'] },
  { clave: 'plan', titulo: T.paginas.plan, href: '/precios', sinonimos: ['pagar', 'pago', 'precio', 'precios', 'plan', 'planes', 'vence', 'suscripción'] },
]

export function resultadosDePaginas(texto: string): Resultado[] {
  const palabras = palabrasDeAyuda(texto)
  return filtrarPorTier(PAGINAS, palabras, (p) => p.titulo, (p) => p.sinonimos, () => '').map((p) => ({
    clave: `pagina-${p.clave}`,
    tipo: 'pagina' as const,
    titulo: p.titulo,
    detalle: T.detalle.pagina,
    href: p.href,
  }))
}

/** AT6a · Lo que se ofrece con el buscador vacío: cada atajo es una acción del índice. */
export const ATAJOS_DEL_BUSCADOR: readonly { titulo: string; accionId: string }[] = [
  { titulo: T.atajos.imprimir, accionId: 'imprimir-tarea' },
  { titulo: T.atajos.mandarUno, accionId: 'mandar-a-un-alumno' },
  { titulo: T.atajos.quienNoLaHizo, accionId: 'quien-falta' },
  { titulo: T.atajos.agregarAlumno, accionId: 'agregar-alumno' },
]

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

/** Los primeros alumnos y, si había más, una fila «Ver los N alumnos» (sin avisar nada se perdían los demás). */
function alumnosConVerTodos(todos: Resultado[], texto: string): Resultado[] {
  if (todos.length <= LIMITES.alumnos) return todos
  const verTodos: Resultado = {
    clave: 'alumnos-ver-todos',
    tipo: 'ver-todos',
    titulo: T.verLosAlumnos(todos.length),
    detalle: T.verLosAlumnosDetalle,
    href: `${RUTA_DE_ALUMNOS}&buscar=${encodeURIComponent(preguntaDe(texto))}`,
  }
  return [...todos.slice(0, LIMITES.alumnos), verTodos]
}

/** Lo que cuenta como «resultado»: ni «Preguntarle a la ayuda» ni «Ver los N». */
const esReal = (f: Resultado) => f.tipo !== 'preguntar' && f.tipo !== 'ver-todos'

export function armarLista(datos: DatosDelBuscador, texto: string): Lista {
  if (!hayQueBuscar(texto)) return VACIA
  const candidatos: GrupoDeResultados[] = [
    { clave: 'alumnos', titulo: T.grupos.alumnos, resultados: alumnosConVerTodos(resultadosDeAlumnos(datos.alumnos, texto), texto) },
    { clave: 'tareas', titulo: T.grupos.tareas, resultados: resultadosDeTareas(datos.tareas, texto).slice(0, LIMITES.tareas) },
    { clave: 'materias', titulo: T.grupos.materias, resultados: resultadosDeMaterias(datos.materias, texto).slice(0, LIMITES.materias) },
    { clave: 'ayuda', titulo: T.grupos.ayuda, resultados: resultadosDeAyuda(datos.acciones, datos.articulos, texto).slice(0, LIMITES.ayuda) },
    { clave: 'paginas', titulo: T.grupos.paginas, resultados: resultadosDePaginas(texto).slice(0, LIMITES.paginas) },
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
  return lista.filas.filter(esReal).length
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
  const reales = lista.filas.filter(esReal)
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
