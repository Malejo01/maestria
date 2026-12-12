import { NextResponse } from 'next/server'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { yaRespondio } from '@/lib/progreso-compartido'
import { cambiarConsentimiento, leerConsentimiento } from '@/lib/progreso-compartido-server'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/**
 * BR3 · «Compartir con tu profe» de una materia que vino de un programa compartido.
 * GET → { deProgramaCompartido, compartir, respondio } (compartir = lo que se comparte HOY: marcado y no retirado;
 * respondio = alguna vez dijo sí o no, BR8).
 * PUT { compartir: boolean } → lo cambia; retirar apaga el detalle en el momento. Solo la dueña; ajena: 404.
 */
async function leerId(params: Promise<{ id: string }>) {
  return idDeLaBaseDeRuta((await params).id)
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = await leerId(params)
  if (!id) return NextResponse.json({ error: 'No reconocemos esa materia. Elegí otra y probá de nuevo.' }, { status: 400 })
  try {
    const c = await leerConsentimiento(viewer.id, id)
    if (!c) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
    return NextResponse.json({ deProgramaCompartido: c.deProgramaCompartido, compartir: c.vigente, respondio: yaRespondio(c) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/compartir', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos cargar los datos. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = await leerId(params)
  if (!id) return NextResponse.json({ error: 'No reconocemos esa materia. Elegí otra y probá de nuevo.' }, { status: 400 })
  const cuerpo = (await req.json().catch(() => null)) as { compartir?: unknown } | null
  if (typeof cuerpo?.compartir !== 'boolean') return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  try {
    const r = await cambiarConsentimiento(viewer.id, id, cuerpo.compartir)
    if (r === 'ajena') return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
    if (r === 'sin_programa') return NextResponse.json({ error: 'Esta materia no viene de un programa compartido' }, { status: 409 })
    if (r === 'sin_migracion') return NextResponse.json({ error: 'Esta función todavía no está disponible.' }, { status: 409 })
    return NextResponse.json({ deProgramaCompartido: true, compartir: r.vigente })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/compartir', operation: 'PUT' })
    return NextResponse.json({ error: 'No pudimos guardar el cambio. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
