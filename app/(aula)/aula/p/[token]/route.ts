import { NextResponse } from 'next/server'
import { canjearLinkPersonal } from '@/lib/links-personales-server'
import { GUEST_COOKIE_NAME, guestCookieOptions, signGuestToken } from '@/lib/guest-session'
import { captureRouteFailure } from '@/lib/observability'
import { GRUPO, LINK_PERSONAL } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const ENCABEZADOS = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' } as const

/** El mismo 404 para todo: token desconocido, vencido, revocado, de un miembro quitado o de una cuenta con Google. */
function noSirve(): Response {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${LINK_PERSONAL.noSirveTitulo}</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem"><h1>${LINK_PERSONAL.noSirveTitulo}</h1><p>${LINK_PERSONAL.noSirveDetalle}</p><p><a href="/">${GRUPO.volverAlInicio}</a></p></body></html>`
  return new Response(html, { status: 404, headers: { ...ENCABEZADOS, 'Content-Type': 'text/html; charset=utf-8' } })
}

/**
 * GET /aula/p/<token> — BS0b1 · El link personal de un alumno invitado.
 *
 * Abrirlo en otro navegador (típico: el de WhatsApp en vez de Chrome) firma la cookie del MISMO invitado y lo manda a «Mis tareas».
 * No gasta el token (se puede abrir de nuevo desde otro celular hasta que venza o la docente lo revoque). El tope por IP lo pone
 * `reglaDeTope` (grupo `link-personal`). Solo reconoce a un invitado: una cuenta con Google entra con su login.
 */
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await params
    const quien = await canjearLinkPersonal(token)
    if (!quien) return noSirve()
    const respuesta = NextResponse.redirect(new URL('/aulas', req.url), 303)
    for (const [k, v] of Object.entries(ENCABEZADOS)) respuesta.headers.set(k, v)
    respuesta.cookies.set(GUEST_COOKIE_NAME, await signGuestToken(quien.guestId), guestCookieOptions())
    return respuesta
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/aula/p/[token]', operation: 'GET' })
    return noSirve()
  }
}
