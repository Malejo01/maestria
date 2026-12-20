import type { ProgramTopic, ProgramUnit } from '@/lib/types'
import { sinTildesYEspacios } from '@/lib/texto-comparable'
import { temarioEscrito, type TemarioEscrito } from '@/lib/temario-escrito'

/**
 * CH1 · Editar los temas de una materia ya creada: solo se quita y se vuelve a poner, nunca se escribe un tema nuevo.
 *
 * Lo quitado sale de `units` (de ahí leen «Para hoy», el plan, el diagnóstico y el progreso por unidad) y se guarda en
 * `pedagogy_profile.temasQuitados` con su unidad y su posición original, para poder volver a ponerlo. Los resultados
 * (`autodidacta_resultados`) no se tocan: un tema vuelve con su historia. Todo es puro: nada lee ni escribe la base.
 */
export interface TemaQuitado {
  /** El tema tal cual estaba (id, nombre, origen). */
  tema: ProgramTopic
  /** La unidad a la que pertenecía, por si salió entera. */
  unidad: { id: string; name: string; caracter?: ProgramUnit['caracter']; caracterManual?: ProgramUnit['caracterManual'] }
  /** Posición de la unidad y del tema en el temario completo (con lo quitado adentro). */
  posUnidad: number
  posTema: number
}

export interface Reparto {
  unidades: ProgramUnit[]
  quitados: TemaQuitado[]
}

const meta = (u: ProgramUnit | TemaQuitado['unidad']): TemaQuitado['unidad'] => ({
  id: u.id,
  name: u.name,
  ...(u.caracter ? { caracter: u.caracter } : {}),
  ...(u.caracterManual ? { caracterManual: u.caracterManual } : {}),
})

/** Lo que se guardó, leído con cuidado: lo que no tiene la forma de un tema quitado se descarta. */
export function leerQuitados(crudo: unknown): TemaQuitado[] {
  if (!Array.isArray(crudo)) return []
  return crudo.flatMap((q): TemaQuitado[] => {
    const tema = q?.tema
    const unidad = q?.unidad
    if (typeof tema?.id !== 'string' || typeof tema?.name !== 'string' || typeof unidad?.id !== 'string' || typeof unidad?.name !== 'string') return []
    const posUnidad = Number.isInteger(q.posUnidad) && q.posUnidad >= 0 ? q.posUnidad : 0
    const posTema = Number.isInteger(q.posTema) && q.posTema >= 0 ? q.posTema : 0
    return [{ tema: tema as ProgramTopic, unidad: meta(unidad), posUnidad, posTema }]
  })
}

/** El temario como era antes de quitar nada: lo de hoy y lo quitado, cada cosa en su lugar. Un tema quitado trae `quitado: true`. */
export function temarioCompleto(unidades: readonly ProgramUnit[], quitados: readonly TemaQuitado[]): { unidad: ProgramUnit; temas: { tema: ProgramTopic; quitado: boolean }[] }[] {
  const completo = unidades.map((u) => ({ unidad: u, temas: u.topics.map((tema) => ({ tema, quitado: false })) }))
  const vigentes = new Set(unidades.flatMap((u) => u.topics.map((t) => t.id)))
  const porUnidad = new Map<string, TemaQuitado[]>()
  for (const q of quitados) {
    if (vigentes.has(q.tema.id)) continue // ya está de vuelta: lo quitado no pisa lo vigente
    porUnidad.set(q.unidad.id, [...(porUnidad.get(q.unidad.id) ?? []), q])
  }
  const sueltas: { unidad: ProgramUnit; temas: { tema: ProgramTopic; quitado: boolean }[]; pos: number }[] = []
  for (const [idUnidad, lista] of porUnidad) {
    const ordenados = [...lista].sort((a, b) => a.posTema - b.posTema)
    const existente = completo.find((c) => c.unidad.id === idUnidad)
    if (existente) {
      for (const q of ordenados) existente.temas.splice(Math.min(q.posTema, existente.temas.length), 0, { tema: q.tema, quitado: true })
    } else {
      const temas: { tema: ProgramTopic; quitado: boolean }[] = []
      for (const q of ordenados) temas.splice(Math.min(q.posTema, temas.length), 0, { tema: q.tema, quitado: true })
      sueltas.push({ unidad: { ...meta(ordenados[0].unidad), topics: [] }, temas, pos: Math.min(...ordenados.map((q) => q.posUnidad)) })
    }
  }
  for (const s of sueltas.sort((a, b) => a.pos - b.pos)) completo.splice(Math.min(s.pos, completo.length), 0, { unidad: s.unidad, temas: s.temas })
  return completo
}

/**
 * Reparte el temario según lo que queda marcado (`conservar`, ids de tema). Un id que no existe se ignora; con 0
 * marcados no hay cambio. Una unidad sin ningún tema marcado sale entera; una unidad que ya venía sin temas no se toca.
 */
export function repartirTemas(unidades: readonly ProgramUnit[], quitados: readonly TemaQuitado[], conservar: readonly string[]): Reparto {
  const completo = temarioCompleto(unidades, quitados)
  const marcados = new Set(conservar)
  const hayAlgunoMarcado = completo.some((c) => c.temas.some((t) => marcados.has(t.tema.id)))
  if (!hayAlgunoMarcado) return { unidades: [...unidades], quitados: [...quitados] }

  const nuevasUnidades: ProgramUnit[] = []
  const nuevosQuitados: TemaQuitado[] = []
  completo.forEach((c, posUnidad) => {
    const quedan = c.temas.filter((t) => marcados.has(t.tema.id)).map((t) => t.tema)
    c.temas.forEach((t, posTema) => {
      if (!marcados.has(t.tema.id)) nuevosQuitados.push({ tema: t.tema, unidad: meta(c.unidad), posUnidad, posTema })
    })
    if (quedan.length > 0 || c.temas.length === 0) nuevasUnidades.push({ ...c.unidad, topics: quedan })
  })
  return { unidades: nuevasUnidades, quitados: nuevosQuitados }
}

/**
 * CO1 · Sumar temas escribiéndolos a una materia ya creada. Mismos topes que la ruta de creación (`/api/autodidacta/materias`):
 * 300 caracteres por nombre, 500 temas en total (activos y quitados) y 30 unidades.
 */
export const TOPES_PARA_SUMAR = { nombre: 300, temas: 500, unidades: 30 } as const

/** Un grupo de temas: a una unidad que ya existe (`unidad` = su id) o a una nueva al final (`unidad: null`, con `nombre` opcional). */
export interface GrupoParaSumar {
  unidad: string | null
  nombre?: string
  temas: string[]
}

export type SumaDeTemas =
  | { ok: true; unidades: ProgramUnit[]; sumados: number; yaEstaban: number; enOtraUnidad: TemaEnOtraUnidad[] }
  | { ok: false; motivo: 'tope' | 'unidad_inexistente' | 'sin_temas' }

/** C105 · Un tema que se sumó aunque ya estaba en otra unidad de la materia (activo o quitado): se suma igual y se avisa. */
export interface TemaEnOtraUnidad {
  tema: string
  unidad: string
}

const comparable = (t: string) => sinTildesYEspacios(t)

/** El primer id `<base><n>` que no esté en `usados`, con n desde `desde`; lo reserva. */
function idLibre(usados: Set<string>, base: string, desde: number): string {
  let n = desde
  while (usados.has(`${base}${n}`)) n++
  const id = `${base}${n}`
  usados.add(id)
  return id
}

/**
 * Suma temas escritos. Un tema que ya está en esa unidad (activo o quitado, sin tildes ni mayúsculas) no se suma y se cuenta en
 * `yaEstaban`. Los ids nuevos no repiten ninguno de la materia, ni de lo activo ni de lo quitado. No muta la entrada y no toca `quitados`.
 */
export function sumarTemas(unidades: readonly ProgramUnit[], quitados: readonly TemaQuitado[], pedido: readonly GrupoParaSumar[]): SumaDeTemas {
  const grupos = pedido.map((g) => ({ ...g, temas: g.temas.map((t) => t.trim()).filter(Boolean) })).filter((g) => g.temas.length > 0)
  if (grupos.length === 0) return { ok: false, motivo: 'sin_temas' }

  const idsDeUnidad = new Set<string>([...unidades.map((u) => u.id), ...quitados.map((q) => q.unidad.id)])
  const idsDeTema = new Set<string>([...unidades.flatMap((u) => u.topics.map((t) => t.id)), ...quitados.map((q) => q.tema.id)])
  let total = unidades.reduce((n, u) => n + u.topics.length, 0) + quitados.length

  const nuevas: ProgramUnit[] = unidades.map((u) => ({ ...u, topics: [...u.topics] }))
  const creadas = new Set<string>()
  let sumados = 0
  let yaEstaban = 0
  const enOtraUnidad: TemaEnOtraUnidad[] = []
  // Dónde estaba cada tema antes del pedido, para avisar los que vuelven en otra unidad.
  const deAntes: { unidadId: string; unidad: string; k: string }[] = [
    ...unidades.flatMap((u) => u.topics.map((t) => ({ unidadId: u.id, unidad: u.name, k: comparable(t.name) }))),
    ...quitados.map((q) => ({ unidadId: q.unidad.id, unidad: q.unidad.name, k: comparable(q.tema.name) })),
  ]

  for (const g of grupos) {
    if (g.temas.some((t) => t.length > TOPES_PARA_SUMAR.nombre) || (g.nombre ?? '').trim().length > TOPES_PARA_SUMAR.nombre) return { ok: false, motivo: 'tope' }
    let destino: ProgramUnit
    const conocidos = new Set<string>()
    if (g.unidad === null) {
      if (nuevas.length >= TOPES_PARA_SUMAR.unidades) return { ok: false, motivo: 'tope' }
      const nombre = (g.nombre ?? '').trim() || `Unidad ${nuevas.length + 1}`
      destino = { id: idLibre(idsDeUnidad, 'ad-u-', nuevas.length + 1), name: nombre, topics: [] }
      nuevas.push(destino)
      creadas.add(destino.id)
    } else {
      const existente = nuevas.find((u) => u.id === g.unidad)
      if (!existente) return { ok: false, motivo: 'unidad_inexistente' }
      destino = existente
      for (const t of destino.topics) conocidos.add(comparable(t.name))
      for (const q of quitados) if (q.unidad.id === destino.id) conocidos.add(comparable(q.tema.name))
    }
    for (const t of g.temas) {
      const k = comparable(t)
      if (conocidos.has(k)) {
        yaEstaban++
        continue
      }
      conocidos.add(k)
      if (total + 1 > TOPES_PARA_SUMAR.temas) return { ok: false, motivo: 'tope' }
      total++
      sumados++
      const otra = deAntes.find((d) => d.k === k && d.unidadId !== destino.id)
      if (otra) enOtraUnidad.push({ tema: t, unidad: otra.unidad })
      destino.topics.push({ id: idLibre(idsDeTema, `${destino.id}-t-`, destino.topics.length + 1), name: t, origin: 'custom' })
    }
  }
  // Una unidad nueva cuyos temas ya estaban todos (repetidos dentro del mismo pedido) no queda vacía.
  const final = nuevas.filter((u) => !creadas.has(u.id) || u.topics.length > 0)
  return { ok: true, unidades: final, sumados, yaEstaban, enOtraUnidad }
}

const MARCA = 'Zz9Marca'

/**
 * Lo que escribió la alumna, repartido en grupos para `sumarTemas`: lo que va antes del primer encabezado cae en la unidad elegida
 * (`elegida`: id o null para una nueva con `nombreNueva`) y cada encabezado abre una unidad nueva. La lectura es la de CN1 (`temarioEscrito`).
 */
export function gruposDelTexto(texto: string, elegida: string | null, nombreNueva: string): { lectura: TemarioEscrito; grupos: GrupoParaSumar[] } {
  const lectura = temarioEscrito(texto)
  if (lectura.unidades.length === 0) return { lectura, grupos: [] }
  // Una marca como primer encabezado separa lo que va antes del primero real (si la unidad de la marca queda vacía, no sale).
  const conMarca = temarioEscrito(`${MARCA}:\n${texto}`).unidades
  // La unidad de la marca, si existe, es la primera de la lectura con marca (por posición, no por nombre). Si el texto mismo abre con
  // un encabezado «Zz9Marca:», la marca quedó vacía (no sale) y esa primera unidad es la de la alumna: la lectura sin marca lo delata.
  const hayMarca = conMarca[0]?.name === MARCA && lectura.unidades[0]?.name !== MARCA
  const antes = hayMarca ? conMarca[0].topics.map((t) => t.name) : []
  const resto = hayMarca ? conMarca.slice(1) : conMarca
  const grupos: GrupoParaSumar[] = []
  if (antes.length > 0) grupos.push({ unidad: elegida, ...(elegida === null && nombreNueva.trim() ? { nombre: nombreNueva.trim() } : {}), temas: antes })
  for (const u of resto) grupos.push({ unidad: null, nombre: u.name, temas: u.topics.map((t) => t.name) })
  return { lectura, grupos }
}
