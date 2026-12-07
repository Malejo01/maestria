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

const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
export const primerNombreDe = (nombre: string): string => nombre.trim().split(/\s+/)[0] || nombre.trim()
/** La inicial del apellido: la ÚLTIMA palabra («María José Pérez» → P), si hay más de una. */
const inicialDelApellido = (nombre: string): string | null => {
  const partes = nombre.trim().split(/\s+/)
  const letra = partes.length > 1 ? partes[partes.length - 1].charAt(0) : ''
  return letra && /\p{L}/u.test(letra) ? letra.toLocaleUpperCase('es') : null
}

/** «Ernesto (Lengua)» + 2 → «Ernesto (Lengua, 2)»; «Ernesto» + 2 → «Ernesto (2)». */
export const conCantidad = (etiqueta: string, n: number): string => (n <= 1 ? etiqueta : etiqueta.endsWith(')') ? `${etiqueta.slice(0, -1)}, ${n})` : `${etiqueta} (${n})`)

/**
 * `juntar: true`  → una etiqueta por etiqueta igual (con su cantidad), y la misma `clave` cuenta una sola vez.
 *                   Sin `clave` NUNCA se asume que dos son la misma persona (dos «Ernesto» sin dato se cuentan).
 *                   Las claves de `invitacion-N` y `alumno-<id>` no pueden coincidir para una misma persona en una
 *                   lista: una invitación usada pasa a ser miembro y deja de listarse como invitación.
 * `juntar: false` → una etiqueta por elemento, en el mismo orden, sin quitar a nadie (un aviso por persona).
 */
export function etiquetarNombres<T extends DeNombre>(
  items: readonly T[],
  opciones: { juntar: boolean; /** Mostrar siempre el grupo (cuando hay). */ siempreGrupo?: boolean },
): Etiquetado<T>[] {
  const vistas = new Set<string>()
  const unicos = opciones.juntar
    ? items.filter((i) => {
        if (!i.clave) return true
        if (vistas.has(i.clave)) return false
        vistas.add(i.clave)
        return true
      })
    : [...items]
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
    // Si aún chocan (misma inicial o sin apellido; sin mayúsculas ni tildes), el grupo los distingue.
    const cuenta = new Map<string, number>()
    for (const i of grupo) cuenta.set(norm(etiqueta.get(i)!), (cuenta.get(norm(etiqueta.get(i)!)) ?? 0) + 1)
    for (const i of grupo) {
      if ((cuenta.get(norm(etiqueta.get(i)!)) ?? 0) > 1 && i.grupo) etiqueta.set(i, `${etiqueta.get(i)} (${i.grupo})`)
    }
  }
  if (opciones.siempreGrupo) {
    for (const i of unicos) if (i.grupo && !etiqueta.get(i)!.endsWith(`(${i.grupo})`)) etiqueta.set(i, `${etiqueta.get(i)} (${i.grupo})`)
  }

  if (!opciones.juntar) return unicos.map((i) => ({ etiqueta: etiqueta.get(i)!, items: [i] }))
  const juntas = new Map<string, { etiqueta: string; items: T[] }>()
  for (const i of unicos) {
    const e = etiqueta.get(i)!
    const k = norm(e)
    const previa = juntas.get(k)
    if (previa) previa.items.push(i)
    else juntas.set(k, { etiqueta: e, items: [i] })
  }
  return [...juntas.values()].map(({ etiqueta: e, items: lista }) => ({ etiqueta: conCantidad(e, lista.length), items: lista }))
}
