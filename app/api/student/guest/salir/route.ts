import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { GUEST_COOKIE_NAME } from '@/lib/guest-session'

export const dynamic = 'force-dynamic'

/**
 * EQC6.1 · POST /api/student/guest/salir: «¿No sos Ana? Entrar con otro nombre». Borra solo la cookie del invitado de este
 * aparato; su fila y lo que hizo quedan. A una cuenta no le hace nada: su sesión se cierra por el camino de siempre.
 *
 * Cuerpo: `{ id }`, el de quien muestra la pantalla. Si ahora está otra persona (una pantalla vieja), 409 y no se toca
 * la cookie: el cliente recarga.
 */
export async function POST(req: Request) {
  const viewer = await getViewer()
  const cuerpo = (await req.json().catch(() => null)) as { id?: unknown } | null
  if (viewer && viewer.id !== cuerpo?.id) return NextResponse.json({ ok: false }, { status: 409 })
  const respuesta = NextResponse.json({ ok: true })
  if (viewer?.isGuest) respuesta.cookies.delete(GUEST_COOKIE_NAME)
  return respuesta
}
