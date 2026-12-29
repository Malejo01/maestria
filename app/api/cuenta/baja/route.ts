import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getViewer } from '@/lib/auth-session'
import { isAdminEmail } from '@/lib/ai-rate-limit'
import { PALABRA_DE_BAJA, type MotivoDeBloqueo } from '@/lib/baja-de-cuenta'
import { bloqueosDeLaCuenta, borrarCuenta, loQueSePierde, personaQueSeBorra } from '@/lib/baja-de-cuenta-server'
import { COOKIE_CONTEXTO_ALUMNO } from '@/lib/contexto-alumno'
import { leerCuerpoJson, pedidoIlegible } from '@/lib/cuerpo-json'
import { GUEST_COOKIE_NAME } from '@/lib/guest-session'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'
import { captureRouteFailure } from '@/lib/observability'
import { esMismoOrigen } from '@/lib/origen-del-pedido'
import { BAJA_DE_CUENTA as T, ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * EQE2.2 (G3) · La baja de la propia cuenta.
 *   GET    → { perdida, bloqueos } (lo que se pierde, contado, y lo que la frena)
 *   DELETE { confirmacion: 'BORRAR' } → { ok: true }
 * Solo con sesión real (nunca invitado); la cuenta, el rol y el email se leen de la base con el id de la sesión.
 */

async function quienPide() {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return null
  const persona = await personaQueSeBorra(viewer.id)
  if (!persona) return null
  return { persona, esAdmin: isAdminEmail(persona.email) || isAdminEmail(viewer.email) }
}

const sinSesion = () => NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })

function frenado(motivo: MotivoDeBloqueo) {
  return NextResponse.json({ codigo: motivo, error: T.conSoporte(T.bloqueos[motivo], LEGAL_CONTACT_EMAIL) }, { status: motivo === 'admin' ? 403 : 409 })
}

export async function GET() {
  try {
    const quien = await quienPide()
    if (!quien) return sinSesion()
    const [perdida, bloqueos] = await Promise.all([loQueSePierde(quien.persona.id), bloqueosDeLaCuenta(quien.persona.id, quien.esAdmin)])
    return NextResponse.json({ rol: quien.persona.rol, perdida, bloqueos })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/cuenta/baja', operation: 'GET' })
    return NextResponse.json({ error: T.noSePudoContar }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    if (!esMismoOrigen(req)) return NextResponse.json({ error: T.otroOrigen }, { status: 403 })
    const quien = await quienPide()
    if (!quien) return sinSesion()
    const cuerpo = await leerCuerpoJson(req)
    if (!cuerpo) return pedidoIlegible()
    if (cuerpo.confirmacion !== PALABRA_DE_BAJA) return NextResponse.json({ error: T.palabraMal(PALABRA_DE_BAJA) }, { status: 400 })
    if (quien.esAdmin) return frenado('admin')

    const resultado = await borrarCuenta(quien.persona, quien.esAdmin)
    if (!resultado.ok) return frenado(resultado.motivo)

    // La cuenta ya no está: fuera las cookies que la nombran (la de sesión la cierra `signOut` en el navegador). No hay archivos
    // de la persona fuera de la base que borrar después.
    try {
      const jar = await cookies()
      jar.delete(GUEST_COOKIE_NAME)
      jar.delete(COOKIE_CONTEXTO_ALUMNO)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/cuenta/baja', operation: 'borrar-cookies' })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/cuenta/baja', operation: 'DELETE' })
    return NextResponse.json({ error: T.fallo }, { status: 500 })
  }
}
