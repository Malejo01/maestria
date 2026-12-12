/**
 * BM2l · La URL de «mis materias». La pide el panel (con los filtros que tenga) y el
 * caparazón (sin filtros, para contar): `fetchCompartido` junta pedidos por URL exacta,
 * así que las dos tienen que armarla con esta misma función.
 */
export interface FiltrosDeMaterias {
  name?: string
  level?: string
  degree?: string
  createdAfter?: string
}

export function urlDeMateriasDelDocente(filtros: FiltrosDeMaterias = {}): string {
  const query = new URLSearchParams()
  if (filtros.name) query.set('name', filtros.name)
  if (filtros.level) query.set('level', filtros.level)
  if (filtros.degree) query.set('degree', filtros.degree)
  if (filtros.createdAfter) query.set('createdAfter', filtros.createdAfter)
  return `/api/teacher/programs?${query.toString()}`
}
