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
export function urlDelPedido(req: Request): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (env && /^https?:\/\//.test(env)) return env.replace(/\/+$/, '')
  try {
    const anfitrion = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
    const protocolo = req.headers.get('x-forwarded-proto') ?? new URL(req.url).protocol.replace(':', '')
    if (anfitrion && /^[a-z0-9.-]+(:\d+)?$/i.test(anfitrion) && (protocolo === 'http' || protocolo === 'https')) return `${protocolo}://${anfitrion}`
    return new URL(req.url).origin
  } catch {
    return urlDelSitio()
  }
}
