/** En qué unidad del temario está un tema; `null` si no está en ninguna. */
export function buscadorDeUnidad<U>(unidades: readonly { id: U; topics: readonly { id: string }[] }[]) {
  return (temaId: string): U | null => unidades.find((u) => u.topics.some((t) => t.id === temaId))?.id ?? null
}
