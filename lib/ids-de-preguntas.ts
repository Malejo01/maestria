/**
 * EQB16.1 · Ids únicos para las preguntas de una tarea guardada.
 *
 * Antes de EQB15.1b/c, agregar, rehacer o completar preguntas podía repetir «q1», y quien busca por id (corregir, en vivo,
 * pistas, diagnóstico) tomaba siempre la primera. La primera aparición conserva su id (lo ya respondido sigue apuntando ahí);
 * las siguientes pasan a `q1-2`, `q1-3`, salteando los que ya existen. Sin nada para cambiar devuelve la misma lista. Puro.
 *
 * Una pregunta sin id recibe `q-<posición>`: es el que ya usaban de respaldo `save-result` y los diagnósticos. Las que se suman del
 * banco («Armarle un repaso con estas») llegan sin id: sin esto no se corregían y la tarea no se podía entregar.
 */
export function conIdsUnicos<T>(preguntas: T[]): T[] {
  const idDe = (p: unknown): string | null => {
    const id = (p as { id?: unknown } | null | undefined)?.id
    return typeof id === 'string' && id !== '' ? id : null
  }
  const todos = preguntas.map(idDe).filter((id): id is string => id !== null)
  const ocupados = new Set(todos)
  const sinId = (p: unknown) => typeof p === 'object' && p !== null && !Array.isArray(p) && ((p as { id?: unknown }).id ?? '') === ''
  if (ocupados.size === todos.length && !preguntas.some(sinId)) return preguntas

  const vistos = new Set<string>()
  const libre = (base: string, n: number) => {
    while (ocupados.has(`${base}-${n}`)) n += 1
    ocupados.add(`${base}-${n}`)
    return `${base}-${n}`
  }
  return preguntas.map((p, indice) => {
    if (sinId(p)) return { ...(p as object), id: libre('q', indice) } as T
    const id = idDe(p)
    if (id === null) return p
    if (!vistos.has(id)) {
      vistos.add(id)
      return p
    }
    return { ...(p as object), id: libre(id, 2) } as T
  })
}
