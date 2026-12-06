/**
 * AK1 · Los temas que el docente abre a la práctica de su grupo.
 *
 * `classrooms.practica_temas` (migración 056) guarda una lista de ids de tema
 * del programa del grupo. NULL = todo el temario, como era antes. Esto es puro:
 * lo que toca la base está en lib/practica-temas-server.ts.
 *
 * La práctica abierta nunca es una evaluación: se guarda con
 * `assignment_id` NULL (la señal del diseño, no el `mode` del cuestionario).
 */

interface TemaDeUnidad {
  id?: unknown
  name?: unknown
}
interface UnidadDelTemario {
  id?: unknown
  name?: unknown
  topics?: TemaDeUnidad[] | null
}

const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')

/** Los ids de todos los temas del programa, en orden y sin repetir. */
export function idsDelTemario(unidades: UnidadDelTemario[] | null | undefined): string[] {
  const ids: string[] = []
  for (const unidad of Array.isArray(unidades) ? unidades : []) {
    for (const tema of Array.isArray(unidad?.topics) ? unidad.topics : []) {
      const id = texto(tema?.id)
      if (id && !ids.includes(id)) ids.push(id)
    }
  }
  return ids
}

/**
 * Lo que dice la columna. NULL, vacío o cualquier cosa que no sea una lista de
 * textos significa «todo el temario» (null): sin la 056 la columna no existe y
 * llega undefined, que cae acá.
 */
export function abiertosDeLaColumna(valor: unknown): string[] | null {
  if (!Array.isArray(valor)) return null
  const ids: string[] = []
  for (const v of valor) {
    const id = texto(v)
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids.length > 0 ? ids : null
}

/**
 * Los abiertos que siguen en el temario (el docente pudo cambiar el programa
 * después de elegir). Si ninguno sigue vivo, null: todo el temario, para que
 * la práctica no quede vacía sin que nadie lo haya decidido.
 */
export function abiertosVivos(unidades: UnidadDelTemario[] | null | undefined, abiertos: string[] | null): string[] | null {
  if (!abiertos) return null
  const vivos = idsDelTemario(unidades)
  const quedan = abiertos.filter((id) => vivos.includes(id))
  return quedan.length > 0 ? quedan : null
}

export type ResultadoDeTemasElegidos =
  | { ok: true; temas: string[] | null }
  | { ok: false; motivo: 'formato' | 'vacio' | 'fuera_del_temario' }

/**
 * Valida lo que manda el docente contra el programa del grupo (nunca contra lo
 * que diga el navegador). `null` vuelve a todo el temario; elegir todos los
 * temas también (queda null, así un tema nuevo del programa entra solo).
 */
export function validarTemasElegidos(unidades: UnidadDelTemario[] | null | undefined, elegidos: unknown): ResultadoDeTemasElegidos {
  if (elegidos === null) return { ok: true, temas: null }
  if (!Array.isArray(elegidos) || elegidos.some((e) => typeof e !== 'string')) return { ok: false, motivo: 'formato' }
  const pedidos = new Set((elegidos as string[]).map((e) => e.trim()).filter(Boolean))
  if (pedidos.size === 0) return { ok: false, motivo: 'vacio' }
  const todos = idsDelTemario(unidades)
  for (const id of pedidos) if (!todos.includes(id)) return { ok: false, motivo: 'fuera_del_temario' }
  const enOrden = todos.filter((id) => pedidos.has(id))
  return { ok: true, temas: enOrden.length === todos.length ? null : enOrden }
}

/** El temario recortado a los temas abiertos (sin las unidades que quedan vacías). Sin lista, el mismo temario. */
export function filtrarUnidades<U extends UnidadDelTemario>(unidades: U[], abiertos: string[] | null): U[] {
  if (!abiertos) return unidades
  const permitidos = new Set(abiertos)
  return unidades
    .map((u) => ({ ...u, topics: (u.topics ?? []).filter((t) => permitidos.has(texto(t?.id))) }))
    .filter((u) => u.topics.length > 0)
}

/** ¿Todos los temas pedidos están abiertos? Sin lista vale todo; con lista, cada pedido necesita id. */
export function temasPedidosAbiertos(pedidos: TemaDeUnidad[] | null | undefined, abiertos: string[] | null): boolean {
  if (!abiertos) return true
  if (!Array.isArray(pedidos) || pedidos.length === 0) return false
  return pedidos.every((t) => abiertos.includes(texto(t?.id)))
}

const clave = (nombre: string) =>
  nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')

/**
 * AQ2 · Cuántos ejercicios de práctica hizo el grupo esta semana en cada tema
 * del temario. Las respuestas guardan el tema por nombre, no por id: se
 * emparejan por nombre (sin tildes ni mayúsculas). Un tema sin respuestas no
 * aparece (0); una respuesta de un tema que ya no está en el programa se descarta.
 */
export function ejerciciosPorTema(
  unidades: UnidadDelTemario[] | null | undefined,
  filas: readonly { topic_name?: unknown; total?: unknown }[],
): Record<string, number> {
  const idsPorNombre = new Map<string, string>()
  for (const unidad of Array.isArray(unidades) ? unidades : []) {
    for (const tema of Array.isArray(unidad?.topics) ? unidad.topics : []) {
      const id = texto(tema?.id)
      const nombre = texto(tema?.name)
      if (id && nombre && !idsPorNombre.has(clave(nombre))) idsPorNombre.set(clave(nombre), id)
    }
  }
  const cuentas: Record<string, number> = {}
  for (const fila of filas) {
    if (typeof fila?.topic_name !== 'string') continue
    const id = idsPorNombre.get(clave(fila.topic_name))
    const total = Number(fila.total)
    if (!id || !Number.isFinite(total) || total <= 0) continue
    cuentas[id] = (cuentas[id] ?? 0) + total
  }
  return cuentas
}
