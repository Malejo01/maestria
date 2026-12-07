/**
 * AY5 · Nombres de pila que no se repiten ni confunden. Una lista de alumnos que dice «Ernesto, Ernesto,
 * Zulema, Zulema» no ayuda: la misma persona en dos grupos se cuenta una vez, y dos personas con el mismo
 * nombre de pila se distinguen con la inicial del apellido («Ernesto G.») y, si aún chocan, con el grupo
 * («Ernesto (Lengua)»). Lo que sigue igual se junta con su cantidad: «Ernesto (2)». Puro.
 */

export interface DeNombre {
  nombre: string
  /** Identificador estable de la persona (si se sabe): la misma clave es la misma persona. */
  clave?: string | null
  /** El grupo o curso, para desambiguar. */
  grupo?: string | null
}

export interface Etiquetado<T> {
  etiqueta: string
  /** Los elementos que esta etiqueta resume (más de uno solo si se juntaron). */
  items: T[]
}

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export const primerNombreDe = (nombre: string): string => nombre.trim().split(/\s+/)[0] || nombre.trim()
const inicialDelApellido = (nombre: string): string | null => {
  const partes = nombre.trim().split(/\s+/)
  const letra = partes.length > 1 ? partes[1].charAt(0) : ''
  return letra && /\p{L}/u.test(letra) ? letra.toLocaleUpperCase('es') : null
}

/** «Ernesto (Lengua)» + 2 → «Ernesto (Lengua, 2)»; «Ernesto» + 2 → «Ernesto (2)». */
export const conCantidad = (etiqueta: string, n: number): string => (n <= 1 ? etiqueta : etiqueta.endsWith(')') ? `${etiqueta.slice(0, -1)}, ${n})` : `${etiqueta} (${n})`)

export function etiquetarNombres<T extends DeNombre>(
  items: readonly T[],
  opciones: { /** Juntar las etiquetas iguales con su cantidad. */ juntar: boolean; /** Mostrar siempre el grupo (cuando hay). */ siempreGrupo?: boolean },
): Etiquetado<T>[] {
  // La misma persona (misma clave) en dos grupos es una sola vez; sin clave, el nombre completo y el grupo.
  const vistos = new Set<string>()
  const unicos = items.filter((i) => {
    const k = i.clave ? `c:${i.clave}` : `n:${norm(i.nombre)}|${norm(i.grupo ?? '')}${opciones.juntar ? '' : `|${vistos.size}`}`
    if (vistos.has(k)) return false
    vistos.add(k)
    return true
  })
  const porPila = new Map<string, T[]>()
  for (const i of unicos) {
    const k = norm(primerNombreDe(i.nombre))
    porPila.set(k, [...(porPila.get(k) ?? []), i])
  }
  const etiqueta = new Map<T, string>()
  for (const grupo of porPila.values()) {
    for (const i of grupo) {
      const pila = primerNombreDe(i.nombre)
      const inicial = grupo.length > 1 ? inicialDelApellido(i.nombre) : null
      etiqueta.set(i, inicial ? `${pila} ${inicial}.` : pila)
    }
    // Si aún chocan (misma inicial o sin apellido), el grupo los distingue.
    const repetidas = new Set([...grupo.map((i) => etiqueta.get(i)!)].filter((e, n, todas) => todas.indexOf(e) !== n))
    for (const i of grupo) {
      if (repetidas.has(etiqueta.get(i)!) && i.grupo) etiqueta.set(i, `${etiqueta.get(i)} (${i.grupo})`)
    }
  }
  if (opciones.siempreGrupo) for (const i of unicos) if (i.grupo && !etiqueta.get(i)!.includes(`(${i.grupo}`)) etiqueta.set(i, `${etiqueta.get(i)} (${i.grupo})`)

  if (!opciones.juntar) return unicos.map((i) => ({ etiqueta: etiqueta.get(i)!, items: [i] }))
  const juntas = new Map<string, T[]>()
  for (const i of unicos) juntas.set(etiqueta.get(i)!, [...(juntas.get(etiqueta.get(i)!) ?? []), i])
  return [...juntas.entries()].map(([e, lista]) => ({ etiqueta: conCantidad(e, lista.length), items: lista }))
}
