/**
 * AG · Búsqueda y filtro de «Mis grupos», del lado del cliente sobre lo que
 * la pantalla ya cargó. Puro.
 */

/** Con más grupos abiertos que esto aparece la búsqueda. */
export const UMBRAL_BUSQUEDA_DE_GRUPOS = 6

const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export interface GrupoBuscable {
  name: string
  teacher_program_id: number
}

/** Los grupos que coinciden con el texto (nombre o materia) y, si hay, con la materia elegida. */
export function filtrarGrupos<G extends GrupoBuscable>(
  grupos: G[],
  { texto, programaId }: { texto: string; programaId: number | null },
  materiaDe: (g: G) => string,
): G[] {
  const q = sinTildes(texto)
  return grupos.filter((g) => {
    if (programaId !== null && g.teacher_program_id !== programaId) return false
    if (!q) return true
    return sinTildes(g.name).includes(q) || sinTildes(materiaDe(g)).includes(q)
  })
}
