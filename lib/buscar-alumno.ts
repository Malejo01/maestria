import { BUSCAR_ALUMNO as T } from '@/lib/textos'

/**
 * AN0 · Encontrar a un alumno en un segundo. Lógica pura: normalizar texto,
 * separar particulares de grupos, filtrar y buscar por nombre. Todo corre en el
 * cliente sobre la lista ya cargada (90 alumnos, sin endpoint nuevo).
 */

/** A qué grupo pertenece alguien y si ahí es particular (lo sumó el docente con una invitación). */
export interface Pertenencia {
  grupoId: number
  grupo: string
  materia: string
  particular: boolean
}

/** Lo mínimo que hace falta de un alumno para filtrarlo y buscarlo. */
export interface AlumnoBuscable {
  clave: string
  userId: string | null
  pendiente: { invitacionId: number } | null
  nombre: string
  /** Sin datos (un servidor viejo): se lo trata como particular. */
  pertenencias?: Pertenencia[]
}

export type Filtro = { tipo: 'todos' } | { tipo: 'particulares' } | { tipo: 'grupo'; id: number }

export interface Seccion<A> {
  clave: string
  /** «Particulares» o «Matemática · 3.º B». */
  titulo: string
  alumnos: A[]
}

/** Minúsculas, sin tildes y con los espacios en uno solo: «  MÓNICA  Pérez » → «monica perez». */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** «Matemática · 3.º B»; si materia y grupo se llaman igual, el nombre una sola vez («Física»). */
export const tituloDe = (p: Pick<Pertenencia, 'materia' | 'grupo'>) =>
  normalizar(p.materia) === normalizar(p.grupo) ? p.materia : `${p.materia} · ${p.grupo}`
const compararTitulos = (a: string, b: string) => a.localeCompare(b, 'es')

export const esParticular = (a: AlumnoBuscable) => !a.pertenencias?.length || a.pertenencias.some((p) => p.particular)
const gruposSinParticular = (a: AlumnoBuscable) => (a.pertenencias ?? []).filter((p) => !p.particular)

/** Los chips de grupo: uno por grupo donde alguien entró por el código, por título. Sin grupos, ninguno. */
export function gruposDe(alumnos: AlumnoBuscable[]): { id: number; titulo: string }[] {
  const porId = new Map<number, string>()
  for (const alumno of alumnos) {
    for (const p of gruposSinParticular(alumno)) porId.set(p.grupoId, tituloDe(p))
  }
  return [...porId].map(([id, titulo]) => ({ id, titulo })).sort((a, b) => compararTitulos(a.titulo, b.titulo))
}

/**
 * ¿Sirven los filtros? Con un solo grupo y ningún particular el chip equivale a
 * «Todos», y sin grupos no hay nada que filtrar.
 */
export function hayFiltros(alumnos: AlumnoBuscable[]): boolean {
  const grupos = gruposDe(alumnos).length
  return grupos > 1 || (grupos === 1 && alumnos.some(esParticular))
}

/** Las etiquetas de una fila: «Particular» y/o el grupo («Matemática · 3.º B»), una por grupo. */
export function etiquetasDe(alumno: AlumnoBuscable): string[] {
  const etiquetas: string[] = []
  if (esParticular(alumno)) etiquetas.push(T.particular)
  const vistos = new Set<number>()
  for (const p of gruposSinParticular(alumno)) {
    if (vistos.has(p.grupoId)) continue
    vistos.add(p.grupoId)
    etiquetas.push(tituloDe(p))
  }
  return etiquetas
}

/**
 * Arma las secciones de la lista. Con «todos»: «Particulares» primero y después
 * un título por grupo. Cada persona aparece UNA vez: en «Particulares» si lo es
 * en algún lado, si no en su primer grupo (por título). El orden de entrada se
 * respeta dentro de cada sección: el que ordena es el que llama.
 */
export function agruparEnSecciones<A extends AlumnoBuscable>(alumnos: A[], filtro: Filtro): Seccion<A>[] {
  if (filtro.tipo === 'particulares') {
    const suyos = alumnos.filter(esParticular)
    return suyos.length ? [{ clave: 'particulares', titulo: T.particulares, alumnos: suyos }] : []
  }
  if (filtro.tipo === 'grupo') {
    const suyos = alumnos.filter((a) => gruposSinParticular(a).some((p) => p.grupoId === filtro.id))
    if (!suyos.length) return []
    const titulo = tituloDe(gruposSinParticular(suyos[0]).find((p) => p.grupoId === filtro.id)!)
    return [{ clave: `grupo-${filtro.id}`, titulo, alumnos: suyos }]
  }

  const particulares: A[] = []
  const porGrupo = new Map<number, Seccion<A>>()
  for (const alumno of alumnos) {
    if (esParticular(alumno)) {
      particulares.push(alumno)
      continue
    }
    const primero = [...gruposSinParticular(alumno)].sort((a, b) => compararTitulos(tituloDe(a), tituloDe(b)))[0]
    const seccion = porGrupo.get(primero.grupoId) ?? { clave: `grupo-${primero.grupoId}`, titulo: tituloDe(primero), alumnos: [] }
    seccion.alumnos.push(alumno)
    porGrupo.set(primero.grupoId, seccion)
  }
  const grupos = [...porGrupo.values()].sort((a, b) => compararTitulos(a.titulo, b.titulo))
  return [...(particulares.length ? [{ clave: 'particulares', titulo: T.particulares, alumnos: particulares }] : []), ...grupos]
}

/**
 * Busca por nombre en TODOS los alumnos. Cada palabra escrita tiene que estar
 * en el nombre (sin mayúsculas ni tildes); los que empiezan con lo escrito van
 * antes. Texto vacío: sin resultados.
 */
export function buscar<A extends AlumnoBuscable>(alumnos: A[], texto: string): A[] {
  const consulta = normalizar(texto)
  if (!consulta) return []
  const palabras = consulta.split(' ')
  const acierto: { alumno: A; empieza: boolean; orden: number }[] = []
  alumnos.forEach((alumno, orden) => {
    const nombre = normalizar(alumno.nombre)
    if (!palabras.every((p) => nombre.includes(p))) return
    acierto.push({ alumno, empieza: nombre.startsWith(consulta), orden })
  })
  return acierto.sort((a, b) => Number(b.empieza) - Number(a.empieza) || a.orden - b.orden).map((a) => a.alumno)
}

/** A dónde lleva una fila: la ficha de la persona o la de su invitación. Sin ninguna, null. */
export function hrefDeFicha(alumno: Pick<AlumnoBuscable, 'userId' | 'pendiente'>): string | null {
  if (alumno.pendiente) return `/teacher/alumnos/invitacion/${alumno.pendiente.invitacionId}`
  if (alumno.userId) return `/teacher/alumnos/${encodeURIComponent(alumno.userId)}`
  return null
}

export const CLAVE_DE_FILTRO = 'maestria:alumnos:filtro'

export function filtroATexto(filtro: Filtro): string {
  return filtro.tipo === 'grupo' ? `grupo:${filtro.id}` : filtro.tipo
}

/** Lo que había guardado, o «todos» si no sirve (otro formato, un grupo que ya no está o ya no hay particulares). */
export function filtroDesdeTexto(texto: string | null, gruposQueHay: number[], hayParticulares = true): Filtro {
  if (texto === 'particulares') return hayParticulares ? { tipo: 'particulares' } : { tipo: 'todos' }
  const grupo = /^grupo:(\d+)$/.exec(texto ?? '')
  if (grupo && gruposQueHay.includes(Number(grupo[1]))) return { tipo: 'grupo', id: Number(grupo[1]) }
  return { tipo: 'todos' }
}

/** LS4 · El texto que viene en `?buscar=` (lo deja «Ver los N alumnos» del buscador de la barra), o ''. */
export function textoDeLaUrl(search: string): string {
  const valor = new URLSearchParams(search).get('buscar') ?? ''
  return valor.replace(/\s+/g, ' ').trim().slice(0, 80)
}
