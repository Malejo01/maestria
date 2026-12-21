/**
 * BW1b · ¿El pedido viene de una página de este mismo sitio? Compara el `Origin` (lo pone el navegador en todo POST) con el host
 * del pedido. Sin `Origin` (curl, otro servidor) no hay una cookie de navegador de por medio: se deja pasar. Un `Origin` de otro sitio
 * o ilegible, no.
 */
export function esMismoOrigen(req: Request): boolean {
  const origen = req.headers.get('origin')
  if (!origen) return true
  try {
    const anfitrion = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? new URL(req.url).host).split(',')[0].trim().toLowerCase()
    return new URL(origen).host.toLowerCase() === anfitrion
  } catch {
    return false
  }
}
