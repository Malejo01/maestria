/**
 * EQB16.1 · Ids únicos para las preguntas de una tarea guardada.
 *
 * Antes de EQB15.1b/c, agregar, rehacer o completar preguntas podía repetir «q1», y quien busca por id (corregir, en vivo,
 * pistas, diagnóstico) tomaba siempre la primera. La primera aparición conserva su id (lo ya respondido sigue apuntando ahí);
 * las siguientes pasan a `q1-2`, `q1-3`, salteando los que ya existen. Sin repetidos devuelve la misma lista. Puro.
 */
export function conIdsUnicos<T>(preguntas: T[]): T[] {
  const idDe = (p: unknown): string | null => {
    const id = (p as { id?: unknown } | null | undefined)?.id
    return typeof id === 'string' && id !== '' ? id : null
  }
  const todos = preguntas.map(idDe).filter((id): id is string => id !== null)
  const ocupados = new Set(todos)
  if (ocupados.size === todos.length) return preguntas

  const vistos = new Set<string>()
  return preguntas.map((p) => {
    const id = idDe(p)
    if (id === null) return p
    if (!vistos.has(id)) {
      vistos.add(id)
      return p
    }
    let n = 2
    while (ocupados.has(`${id}-${n}`)) n += 1
    ocupados.add(`${id}-${n}`)
    return { ...(p as object), id: `${id}-${n}` } as T
  })
}
