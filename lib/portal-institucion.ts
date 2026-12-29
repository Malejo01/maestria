/**
 * BV1 · El portal del instituto (`/i/<slug>`), la parte pura: la llave global, el slug y cómo se agrupan los programas
 * asignados en carreras → años → materias. Lo que toca la base está en `lib/portal-institucion-server.ts`.
 * Decisión y alcance: docs/decisiones/bv0-portal-institucion.md.
 */

/** La llave global del portal (apagada por defecto). La otra llave es `instituciones.portal_activo`, por instituto. */
export function portalGlobalActivo(env: Record<string, string | undefined> = process.env): boolean {
  return env.MAESTRIA_PORTAL_INSTITUCION === '1'
}

export const LARGO_MAXIMO_DEL_SLUG_DE_INSTITUTO = 40
export const LARGO_MAXIMO_DE_LA_DESCRIPCION = 600
export const MAXIMO_DE_CARRERAS = 30

/** El slug del instituto: minúsculas, números y guiones simples, de 3 a 40, sin guion al principio ni al final. */
export function slugDeInstitutoValido(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    valor.length >= 3 &&
    valor.length <= LARGO_MAXIMO_DEL_SLUG_DE_INSTITUTO &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(valor)
  )
}

/** Una propuesta de slug a partir del nombre («Instituto Demo N.º 3» → «instituto-demo-n-3»). Puede no ser válida (muy corta). */
export function sugerirSlugDeInstituto(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LARGO_MAXIMO_DEL_SLUG_DE_INSTITUTO)
    .replace(/-+$/g, '')
}

/** El orden de carreras que se guarda: textos recortados, sin vacíos ni repetidos (sin distinguir mayúsculas), con tope. */
export function normalizarCarreras(entrada: unknown): string[] {
  if (!Array.isArray(entrada)) return []
  const vistas = new Set<string>()
  const salida: string[] = []
  for (const v of entrada) {
    if (typeof v !== 'string') continue
    const nombre = v.trim().replace(/\s+/g, ' ').slice(0, 120)
    const clave = nombre.toLocaleLowerCase('es')
    if (!nombre || vistas.has(clave)) continue
    vistas.add(clave)
    salida.push(nombre)
    if (salida.length >= MAXIMO_DE_CARRERAS) break
  }
  return salida
}

/** Un programa publicado y asignado, como lo necesita la portada (sin temario completo). */
export interface ProgramaDelPortal {
  slug: string
  nombre: string
  carrera: string
  anio: number | null
  unidades: number
  temas: number
}

export interface MateriaDelPortal {
  slug: string
  nombre: string
  unidades: number
  temas: number
}

export interface AnioDelPortal {
  /** null: el programa no dice el año. */
  anio: number | null
  materias: MateriaDelPortal[]
}

export interface CarreraDelPortal {
  /** '' si el programa no dice la carrera (la pantalla lo muestra con el texto de «Otras materias»). */
  nombre: string
  anios: AnioDelPortal[]
}

export interface PortalDeInstituto {
  id: number
  slug: string
  nombre: string
  descripcion: string
  carreras: CarreraDelPortal[]
  /** Cuántas materias hay en total (para decidir si se muestra el buscador). */
  materias: number
}

/** L20-c · Un programa que el resumen del admin nombra. `clave` es la de `/admin/programas/<clave>`. */
export interface ProgramaNombrado {
  clave: string
  nombre: string
}

export interface LoQueVeElPortal {
  /** Los asignados publicados: los que salen en la portada. */
  visibles: number
  /** Los asignados en borrador o archivados. */
  noSeVen: number
  /** De los visibles, los que no dicen el año: caen en «Otras materias». */
  otrasMaterias: number
  /** L20-c · Cuáles son los de `noSeVen`. */
  noSeVenProgramas: ProgramaNombrado[]
  /** L20-c · Cuáles son los de `otrasMaterias`. */
  otrasProgramas: ProgramaNombrado[]
}

/** L19-c · El resumen para el admin de lo que muestra la portada con los programas asignados. */
export function loQueVeElPortal({
  programas,
  asignados,
}: {
  programas: readonly (ProgramaNombrado & { id: number; anio: number | null; estado: 'publicado' | 'borrador' | 'archivado' })[]
  asignados: readonly number[]
}): LoQueVeElPortal {
  const delInstituto = programas.filter((p) => asignados.includes(p.id))
  const visibles = delInstituto.filter((p) => p.estado === 'publicado')
  const nombrar = ({ clave, nombre }: ProgramaNombrado): ProgramaNombrado => ({ clave, nombre })
  const noSeVen = delInstituto.filter((p) => p.estado !== 'publicado').map(nombrar)
  const otras = visibles.filter((p) => p.anio === null).map(nombrar)
  return {
    visibles: visibles.length,
    noSeVen: noSeVen.length,
    otrasMaterias: otras.length,
    noSeVenProgramas: noSeVen,
    otrasProgramas: otras,
  }
}

/** Con más materias que esto, la portada muestra el buscador. */
export const MATERIAS_PARA_EL_BUSCADOR = 8

const comparar = (a: string, b: string) => a.localeCompare(b, 'es', { sensitivity: 'base' })

/**
 * Carreras → años → materias. Las carreras en el orden de `orden` (sin distinguir mayúsculas); las que no están, después,
 * en orden alfabético; la carrera vacía, al final. Los años de menor a mayor, con «sin año» al final. Las materias por nombre.
 */
export function armarCarreras(programas: readonly ProgramaDelPortal[], orden: readonly string[] = []): CarreraDelPortal[] {
  const porCarrera = new Map<string, { nombre: string; porAnio: Map<number | null, MateriaDelPortal[]> }>()
  for (const p of programas) {
    const nombre = p.carrera.trim()
    const clave = nombre.toLocaleLowerCase('es')
    let c = porCarrera.get(clave)
    if (!c) {
      c = { nombre, porAnio: new Map() }
      porCarrera.set(clave, c)
    }
    const anio = p.anio !== null && Number.isFinite(p.anio) ? p.anio : null
    const lista = c.porAnio.get(anio) ?? []
    lista.push({ slug: p.slug, nombre: p.nombre, unidades: p.unidades, temas: p.temas })
    c.porAnio.set(anio, lista)
  }
  const posicion = new Map(orden.map((n, i) => [n.trim().toLocaleLowerCase('es'), i] as const))
  const claves = [...porCarrera.keys()].sort((a, b) => {
    if (a === '' || b === '') return a === '' ? (b === '' ? 0 : 1) : -1
    const pa = posicion.get(a)
    const pb = posicion.get(b)
    if (pa !== undefined && pb !== undefined) return pa - pb
    if (pa !== undefined) return -1
    if (pb !== undefined) return 1
    return comparar(porCarrera.get(a)!.nombre, porCarrera.get(b)!.nombre)
  })
  return claves.map((clave) => {
    const c = porCarrera.get(clave)!
    const anios = [...c.porAnio.entries()]
      .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a - b))
      .map(([anio, materias]) => ({ anio, materias: [...materias].sort((x, y) => comparar(x.nombre, y.nombre)) }))
    return { nombre: c.nombre, anios }
  })
}

/** Para el buscador de la portada: sin tildes ni mayúsculas. */
export function textoParaBuscar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Las carreras con solo las materias cuyo nombre (o el de la carrera) contiene lo buscado; sin años ni carreras vacías. */
export function filtrarCarreras(carreras: readonly CarreraDelPortal[], busqueda: string): CarreraDelPortal[] {
  const q = textoParaBuscar(busqueda)
  if (!q) return [...carreras]
  const salida: CarreraDelPortal[] = []
  for (const c of carreras) {
    const enLaCarrera = textoParaBuscar(c.nombre).includes(q)
    const anios = c.anios
      .map((a) => ({ anio: a.anio, materias: enLaCarrera ? a.materias : a.materias.filter((m) => textoParaBuscar(m.nombre).includes(q)) }))
      .filter((a) => a.materias.length > 0)
    if (anios.length > 0) salida.push({ nombre: c.nombre, anios })
  }
  return salida
}

/** L50 (C610) · La ruta en minúsculas si la dirección vino con mayúsculas y así es válida; si no, null (no se redirige). */
export function direccionEnMinusculas(slug: string, consulta: Record<string, string | string[] | undefined> = {}, pagina = ''): string | null {
  const bajo = slug.toLowerCase()
  if (bajo === slug || !slugDeInstitutoValido(bajo)) return null
  const q = new URLSearchParams(Object.entries(consulta).flatMap(([k, v]) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => [k, x]))))
  return `/i/${[bajo, pagina].filter(Boolean).join('/')}${q.size ? `?${q}` : ''}`
}
