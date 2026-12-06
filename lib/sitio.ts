/**
 * La URL pública del sitio, para los links absolutos (los de difusión de V1,
 * los metadatos y el sitemap de V5). Cambiar al dominio propio es cargar
 * `NEXT_PUBLIC_SITE_URL` en Vercel; el valor de abajo es sólo el de siempre.
 */
export const URL_DEL_SITIO_POR_DEFECTO = 'https://maestria-edu.vercel.app'

export function urlDelSitio(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  const valor = env && /^https?:\/\//.test(env) ? env : URL_DEL_SITIO_POR_DEFECTO
  return valor.replace(/\/+$/, '')
}

/**
 * AO7 · La URL para un link que se arma en el momento (el del informe para la
 * familia). Si `NEXT_PUBLIC_SITE_URL` está cargada, manda esa (el dominio
 * propio); si no, el origen del pedido, así en staging o en una vista previa
 * el link abre ahí y no en producción. Sin ninguno, el de siempre.
 */
/** Sólo se confía en el host del pedido si es local, una vista previa de Vercel o el del sitio. */
export function hostConfiable(anfitrion: string): boolean {
  const host = anfitrion.toLowerCase().replace(/:\d+$/, '')
  if (host === 'localhost' || host === '127.0.0.1') return true
  if (host.endsWith('.vercel.app')) return true
  try {
    return host === new URL(urlDelSitio()).hostname
  } catch {
    return false
  }
}

export function urlDelPedido(req: Request): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (env && /^https?:\/\//.test(env)) return env.replace(/\/+$/, '')
  try {
    const anfitrion = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
    const protocolo = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')
    if (anfitrion && /^[a-z0-9.-]+(:\d+)?$/i.test(anfitrion) && (protocolo === 'http' || protocolo === 'https') && hostConfiable(anfitrion)) {
      return `${protocolo}://${anfitrion}`
    }
    const origen = new URL(req.url)
    return hostConfiable(origen.host) ? origen.origin : urlDelSitio()
  } catch {
    return urlDelSitio()
  }
}
