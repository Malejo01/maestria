import { NextResponse } from 'next/server'
import { leerBaja } from '@/lib/email/baja'
import { aplicarBaja, revertirBaja, tieneLa054 } from '@/lib/email/preferencias-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Tanda AI · AI1 · La baja de los mails, sin login: la autoriza el token firmado
 * del link (lib/email/baja.ts), que lleva el docente y el tipo.
 *
 *   POST ?t=<token>                      → aplica la baja (es el one-click de
 *                                          List-Unsubscribe-Post: el cuerpo es
 *                                          «List-Unsubscribe=One-Click», no se lee)
 *   POST ?t=<token> {"accion":"todo"}    → «No quiero ningún mail»
 *   POST ?t=<token> {"accion":"volver"}  → «Volver a recibirlos» (deshace la baja de ese tipo)
 *
 * El id del docente sale SIEMPRE del token, nunca del cuerpo.
 */
export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get('t')
  const leido = leerBaja(token)
  if (!leido.ok) return NextResponse.json({ error: ERRORES_API.elLinkNoEsValidoO }, { status: 400 })

  let accion: string | null = null
  try {
    const cuerpo = (await req.json()) as { accion?: unknown }
    if (typeof cuerpo?.accion === 'string') accion = cuerpo.accion
  } catch {
    // El one-click manda un formulario, no JSON: es la baja común.
  }

  try {
    if (!(await tieneLa054())) return NextResponse.json({ error: ERRORES_API.todaviaNoDisponible2 }, { status: 503 })
    if (accion === 'volver') await revertirBaja(leido.userId, leido.tipo)
    else if (accion === 'todo') await aplicarBaja(leido.userId, 'todo')
    else await aplicarBaja(leido.userId, leido.tipo)
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/avisos-mail/baja', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
