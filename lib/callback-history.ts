/**
 * BE2 · A dónde vuelve quien entra a «Mi progreso» sin sesión: a la misma pantalla,
 * con su query (`?tab=reforzar`, `?intento=…`). Sólo se arma un destino relativo
 * que empieza con `/history`: nada de rutas ajenas ni de URL completas.
 */
export function callbackDeHistory(query: Record<string, string | string[] | undefined>): string {
  const params = new URLSearchParams()
  for (const [clave, valor] of Object.entries(query)) {
    for (const v of Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]) params.append(clave, v)
  }
  const texto = params.toString()
  const destino = texto ? `/history?${texto}` : '/history'
  return /^\/history(\?|$)/.test(destino) && !destino.startsWith('//') ? destino : '/history'
}
