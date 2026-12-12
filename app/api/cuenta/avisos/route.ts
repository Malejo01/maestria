import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getTeacherViewer } from '@/lib/auth-session'
import { guardarPreferencias, leerPreferencias, tieneLa054 } from '@/lib/email/preferencias-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * Tanda AI · AI1 · Qué mails quiere el docente. El id es el del viewer, nunca
 * uno que mande el cliente. Sin la migración 054: `disponible: false`.
 *   GET   → { disponible, preferencias }
 *   PATCH → { bienvenida?, semanal?, practico? } (booleanos) → { disponible, preferencias }
 */
const esquema = z
  .object({ bienvenida: z.boolean().optional(), semanal: z.boolean().optional(), practico: z.boolean().optional() })
  .strict()

export async function GET() {
  const viewer = await getTeacherViewer()
  if (!viewer) return NextResponse.json({ error: 'Necesitás entrar como docente' }, { status: 401 })
  try {
    if (!(await tieneLa054())) return NextResponse.json({ disponible: false })
    return NextResponse.json({ disponible: true, preferencias: await leerPreferencias(viewer.id) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/cuenta/avisos', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer tus avisos. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const viewer = await getTeacherViewer()
  if (!viewer) return NextResponse.json({ error: 'Necesitás entrar como docente' }, { status: 401 })
  const cuerpo = esquema.safeParse(await req.json().catch(() => null))
  if (!cuerpo.success) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  try {
    if (!(await tieneLa054())) return NextResponse.json({ disponible: false }, { status: 503 })
    return NextResponse.json({ disponible: true, preferencias: await guardarPreferencias(viewer.id, cuerpo.data) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/cuenta/avisos', operation: 'PATCH' })
    return NextResponse.json({ error: 'No pudimos guardar el cambio. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
