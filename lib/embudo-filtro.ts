import { normalizarUtm } from '@/lib/origen'

/**
 * BF3 · El filtro de /admin/embudo por campaña (`utm_campaign`) y por anuncio
 * (`utm_content`). Viaja por query string (`?campana=…&anuncio=…`), así que la
 * página sigue siendo un server component y el filtro se puede compartir como link.
 * Todo puro: lo que toca la base está en `embudo-hitos-server.ts`.
 */
export interface FiltroDelEmbudo {
  campana: string | null
  anuncio: string | null
}

type Params = Record<string, string | string[] | undefined> | URLSearchParams

const primero = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/** Lo que dice la URL, normalizado como las UTM (minúsculas, sin basura). Un valor inválido es «sin filtro». */
export function filtroDeLaUrl(params: Params): FiltroDelEmbudo {
  const leer = (k: string) => (params instanceof URLSearchParams ? (params.get(k) ?? undefined) : primero(params[k]))
  return { campana: normalizarUtm(leer('campana')), anuncio: normalizarUtm(leer('anuncio')) }
}

export const hayFiltro = (f: FiltroDelEmbudo): boolean => f.campana !== null || f.anuncio !== null

/** Deja sólo lo que está en `ids`. Con `ids` en null (sin filtro) devuelve todo. */
export function filtrarPorIds<T>(items: readonly T[], idDe: (item: T) => string | undefined, ids: ReadonlySet<string> | null): T[] {
  if (ids === null) return [...items]
  return items.filter((i) => {
    const id = idDe(i)
    return id !== undefined && ids.has(id)
  })
}
