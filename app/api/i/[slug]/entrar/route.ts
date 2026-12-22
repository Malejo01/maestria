import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { GUEST_COOKIE_NAME, guestCookieOptions, newGuestId, signGuestToken } from '@/lib/guest-session'
import { captureRouteFailure } from '@/lib/observability'
import { registrarOrigen } from '@/lib/origen-server'
import { leerPortal } from '@/lib/portal-institucion-server'
import { LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA, crearInvitadoDelPortal } from '@/lib/portal-entrada-server'
import { nombreDePersonaLimpio } from '@/lib/texto-de-campo'
import { PORTAL } from '@/lib/textos'

export const dynamic = 'force-dynamic'

const Cuerpo = z.object({ nombre: z.unknown().optional() })

/**
 * BV4 · POST /api/i/<slug>/entrar { nombre }: la entrada sin cuenta al portal de un instituto.
 *
 * Si ya hay alguien (cuenta o invitado con su cookie) no crea otro: devuelve quién es. Si no, crea un invitado SIN grupo (mismo
 * `newGuestId`, cookie y tope de nombre que `/api/classrooms/join`) y registra el canal de su primera visita. Con el portal apagado
 * (la variable global, `portal_activo` o sin la 074) es la 404 de siempre. El tope por IP (150 por hora, COM1a) lo pone `reglaDeTope`.
 */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  try {
    const portal = await leerPortal(slug)
    if (!portal) return NextResponse.json({ error: PORTAL.errores.noEncontrado }, { status: 404 })

    const viewer = await getViewer()
    if (viewer) return NextResponse.json({ ok: true, nombre: viewer.displayName, esInvitado: viewer.isGuest, creado: false })

    const cuerpo = await leerCuerpoJson(req)
    if (cuerpo === null) return pedidoIlegible()
    const leido = Cuerpo.safeParse(cuerpo)
    const nombre = leido.success ? nombreDePersonaLimpio(leido.data.nombre, LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA) : ''
    if (!nombre) return NextResponse.json({ error: PORTAL.errores.nombreVacio, needsName: true }, { status: 400 })

    const guestId = newGuestId()
    await crearInvitadoDelPortal(guestId, nombre)
    // V1: el canal del link de su primera visita, si vino de uno.
    await registrarOrigen(guestId)

    const respuesta = NextResponse.json({ ok: true, nombre, esInvitado: true, creado: true })
    respuesta.cookies.set(GUEST_COOKIE_NAME, await signGuestToken(guestId), guestCookieOptions())
    return respuesta
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/i/[slug]/entrar', operation: 'POST' })
    return NextResponse.json({ error: PORTAL.errores.red }, { status: 500 })
  }
}
