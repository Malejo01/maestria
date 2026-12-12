import { NextResponse } from 'next/server'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { esMomento, opinionValida } from '@/lib/opiniones'
import { guardarOpinion, hayEncuestaPendiente } from '@/lib/opiniones-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * BR4 · La encuesta de una materia personal.
 * GET ?momento=segunda_practica|post_examen → { pendiente }: si hay que mostrar la tarjeta. Sin la 072: false.
 * POST { momento, puntaje, recomendaria?, comentario? } o { momento, cerrada: true } → guarda, una sola vez.
 * Solo la dueña de la materia; ajena: 404.
 */
async function leerId(params: Promise<{ id: string }>) {
  return idDeLaBaseDeRuta((await params).id)
}

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = await leerId(params)
  const momento = new URL(req.url).searchParams.get('momento')
  if (!id || !esMomento(momento)) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  try {
    const pendiente = await hayEncuestaPendiente(viewer.id, id, momento)
    if (pendiente === null) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
    return NextResponse.json({ pendiente })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/opinion', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos cargar los datos. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = await leerId(params)
  if (!id) return NextResponse.json({ error: 'No reconocemos esa materia. Elegí otra y probá de nuevo.' }, { status: 400 })
  const opinion = opinionValida(await req.json().catch(() => null))
  if (!opinion) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  try {
    const r = await guardarOpinion(viewer.id, id, opinion)
    if (r === 'ajena') return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
    if (r === 'no_corresponde') return NextResponse.json({ error: 'Todavía no corresponde esta encuesta' }, { status: 409 })
    if (r === 'sin_migracion') return NextResponse.json({ error: 'Esta función todavía no está disponible.' }, { status: 409 })
    return NextResponse.json({ ok: true, repetida: r === 'repetida' })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/opinion', operation: 'POST' })
    return NextResponse.json({ error: 'No pudimos guardar el cambio. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
