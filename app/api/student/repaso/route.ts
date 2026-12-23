import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { paraRepasarHoy } from '@/lib/repaso-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * Ronda X · X2 — GET /api/student/repaso[?materia=Nombre]: las preguntas que
 * tocan hoy en el repaso espaciado. No llama a la IA ni descuenta usos. CW3: el
 * invitado lo recibe solo con `?materia=` (el invitado del portal practica y sus
 * intentos se guardan); sin materia, `[]` (así «Mis grupos» de /aula no cambia).
 * Se lee solo con `viewer.id`.
 */
export async function GET(req: Request) {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ preguntas: [] })
  const materia = new URL(req.url).searchParams.get('materia')?.slice(0, 200) || undefined
  if (viewer.isGuest && !materia) return NextResponse.json({ preguntas: [] })
  try {
    return NextResponse.json({ preguntas: await paraRepasarHoy(viewer.id, materia) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/repaso', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosArmarElRepasoProba }, { status: 500 })
  }
}
