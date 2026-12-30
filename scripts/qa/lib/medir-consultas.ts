/**
 * L69 · Anota las consultas que salen de `lib/` (mirando el pedido HTTP del driver de Neon) para volver a medirlas:
 * filas y `pg_column_size`. Nunca guarda ni imprime lo que devuelven.
 */
export interface Consulta {
  query: string
  params: unknown[]
}
export interface Pedido {
  consultas: Consulta[]
  ms: number
  /** Código de Postgres si la base rechazó el pedido (varias funciones de `lib/` se lo tragan). */
  error: string | null
}

export function consultasDelCuerpo(cuerpo: unknown): Consulta[] {
  if (typeof cuerpo !== 'string') return []
  const json = JSON.parse(cuerpo) as { query?: string; params?: unknown[]; queries?: { query: string; params?: unknown[] }[] }
  const lista = json.queries ?? (json.query ? [{ query: json.query, params: json.params }] : [])
  return lista.map((c) => ({ query: c.query, params: c.params ?? [] }))
}

export function anotando(pedirDeVerdad: typeof fetch, pedidos: Pedido[], ahora: () => number = () => performance.now()) {
  return async (url: string | URL | Request, opciones?: RequestInit) => {
    const desde = ahora()
    const respuesta = await pedirDeVerdad(url, opciones)
    const ms = ahora() - desde
    let error: string | null = null
    if (!respuesta.ok) {
      const cuerpo = (await respuesta.clone().json().catch(() => null)) as { code?: string } | null
      // Solo el código: el mensaje puede citar datos.
      error = cuerpo?.code ?? `HTTP ${respuesta.status}`
    }
    pedidos.push({ consultas: consultasDelCuerpo(opciones?.body), ms, error })
    return respuesta
  }
}

export const consultaDeMedida = (query: string) =>
  `SELECT COUNT(*)::int AS filas, COALESCE(SUM(pg_column_size(t.*)), 0)::bigint AS bytes FROM (${query}\n) AS t`

/** Un nombre para la tabla de resultados, sin nada de los datos: las tablas que nombra. */
export function nombreDeConsulta(query: string): string {
  const tablas = [...query.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)\b/gi)].map((m) => m[1]).filter((t) => !/^(unnest|jsonb_array_elements|lateral)$/i.test(t))
  const distinta = /\bDISTINCT\b/i.test(query) ? ' (distinct)' : ''
  return `${[...new Set(tablas)].join(' + ') || 'sin tabla'}${distinta}`
}
