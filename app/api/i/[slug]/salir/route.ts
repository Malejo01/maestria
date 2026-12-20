import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { GUEST_COOKIE_NAME } from '@/lib/guest-session'

export const dynamic = 'force-dynamic'

/**
 * BV4 · POST /api/i/<slug>/salir: «¿No sos vos? Empezar de nuevo» (antes «No soy {nombre}»). Borra la cookie del invitado (en una compu compartida o en el proyector, la
 * siguiente persona vuelve a poner su nombre). La fila del invitado y su progreso quedan. A una cuenta no le hace nada: su sesión
 * se cierra por el camino de siempre.
 */
export async function POST() {
  const viewer = await getViewer()
  const respuesta = NextResponse.json({ ok: true })
  if (viewer?.isGuest) respuesta.cookies.delete(GUEST_COOKIE_NAME)
  return respuesta
}
