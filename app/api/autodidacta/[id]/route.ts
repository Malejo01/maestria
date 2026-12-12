import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { archivarMateria, cambiarFechaDeExamen, cambiarNombreDeMateria, leerMateriaPersonal, nombreDeMateriaValido } from '@/lib/autodidacta-server'
import { fechaDeExamenValida } from '@/lib/autodidacta'
import { AUTODIDACTA } from '@/lib/textos'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'

/** Ronda T · E1 — GET: la materia personal con lo que sabe, lo que tiene que reforzar y el plan. Ajena: 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = Number((await params).id)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: 'No reconocemos esa materia. Elegí otra y probá de nuevo.' }, { status: 400 })
  try {
    const materia = await leerMateriaPersonal(viewer.id, id)
    if (!materia) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
    return NextResponse.json(materia)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos cargar los datos. Probá de nuevo en un momento.' }, { status: 500 })
  }
}

/**
 * Ronda U · U2 — PATCH { fechaExamen }: cambia la fecha del examen. Con el pase
 * vigente, el pase se corre a la fecha nueva + 7 días una sola vez y nunca se
 * acorta. Ajena: 404.
 * LS24 — PATCH { nombre }: cambia sólo el nombre (2 a 120 caracteres). Sin
 * `fechaExamen` no toca la fecha ni el pase.
 * BK3 — PATCH { archivar: boolean }: «Aprobé» archiva la materia (true) o la
 * vuelve a la lista (false). Solo la dueña; ajena: 404.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const id = Number((await params).id)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: 'No reconocemos esa materia. Elegí otra y probá de nuevo.' }, { status: 400 })
  const cuerpo = (await req.json().catch(() => null)) as { fechaExamen?: unknown; nombre?: unknown; archivar?: unknown } | null
  if (cuerpo?.archivar !== undefined) {
    if (typeof cuerpo.archivar !== 'boolean') return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
    try {
      const cambio = await archivarMateria(viewer.id, id, cuerpo.archivar)
      if (!cambio) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
      return NextResponse.json(cambio)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
      return NextResponse.json({ error: 'No pudimos archivar. Probá de nuevo en un momento.' }, { status: 500 })
    }
  }
  if (cuerpo?.nombre !== undefined && cuerpo.fechaExamen === undefined) {
    const nombre = nombreDeMateriaValido(cuerpo.nombre)
    if (!nombre) return NextResponse.json({ error: AUTODIDACTA.nombreInvalido }, { status: 400 })
    try {
      const cambio = await cambiarNombreDeMateria(viewer.id, id, nombre)
      if (!cambio) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
      return NextResponse.json(cambio)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
      return NextResponse.json({ error: 'No pudimos cambiar el nombre. Probá de nuevo en un momento.' }, { status: 500 })
    }
  }
  const fecha = cuerpo?.fechaExamen
  if (!fechaDeExamenValida(fecha, new Date())) return NextResponse.json({ error: AUTODIDACTA.fechaInvalida }, { status: 400 })
  try {
    const cambio = await cambiarFechaDeExamen(viewer.id, id, fecha)
    if (!cambio) return NextResponse.json({ error: 'Materia no encontrada' }, { status: 404 })
    return NextResponse.json(cambio)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
    return NextResponse.json({ error: 'No pudimos cambiar la fecha. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
