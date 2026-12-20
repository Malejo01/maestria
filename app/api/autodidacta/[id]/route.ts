import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { archivarMateria, cambiarFechaDeExamen, cambiarTemasDeMateria, cambiarNombreDeMateria, leerMateriaPersonal, nombreDeMateriaValido } from '@/lib/autodidacta-server'
import { fechaDeExamenValida } from '@/lib/autodidacta'
import { AUTODIDACTA, ERRORES_API } from '@/lib/textos'
import { captureRouteFailure } from '@/lib/observability'
import { viewerParaMateriaDe } from '@/lib/portal-materia-server'

export const dynamic = 'force-dynamic'

/** Ronda T · E1 — GET: la materia personal con lo que sabe, lo que tiene que reforzar y el plan. Ajena: 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  // BV5 · Una cuenta pasa siempre; un invitado solo si la materia es suya y del portal de un instituto (viewerParaMateria).
  const quien = await viewerParaMateriaDe(await getViewer(), id)
  if (!quien) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const { viewer } = quien
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  try {
    const materia = await leerMateriaPersonal(viewer.id, id, new Date(), { invitado: quien.portal !== null })
    if (!materia) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    return NextResponse.json(materia)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}

/**
 * Ronda U · U2 — PATCH { fechaExamen }: cambia la fecha del examen. Con el pase
 * vigente, el pase se corre a la fecha nueva + 7 días una sola vez y nunca se
 * acorta. Ajena: 404.
 * LS24 — PATCH { nombre }: cambia sólo el nombre (2 a 120 caracteres). Sin
 * `fechaExamen` no toca la fecha ni el pase.
 * CH1 — PATCH { temas: string[] }: los ids de los temas que quedan. Lo desmarcado se quita (y se puede volver a poner); los
 * nombres salen del servidor, nunca del cuerpo. Programa compartido o curso: 409. Sin temas: 400.
 * BK3 — PATCH { archivar: boolean }: «Aprobé» archiva la materia (true) o la
 * vuelve a la lista (false). Solo la dueña; ajena: 404.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const id = Number((await params).id)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  const cuerpo = (await req.json().catch(() => null)) as { fechaExamen?: unknown; nombre?: unknown; archivar?: unknown; temas?: unknown } | null
  if (cuerpo?.temas !== undefined) {
    const temas = cuerpo.temas
    if (!Array.isArray(temas) || temas.length === 0 || temas.length > 500 || !temas.every((t) => typeof t === 'string' && t.length > 0 && t.length <= 200)) {
      return NextResponse.json({ error: ERRORES_API.temasIlegibles }, { status: 400 })
    }
    try {
      const cambio = await cambiarTemasDeMateria(viewer.id, id, temas as string[])
      if (cambio.ok) return NextResponse.json({ unidades: cambio.unidades, temas: cambio.temas, quitados: cambio.quitados })
      if (cambio.motivo === 'no_encontrada') return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
      if (cambio.motivo === 'sin_temas') return NextResponse.json({ error: ERRORES_API.temasIlegibles }, { status: 400 })
      return NextResponse.json({ error: cambio.motivo === 'compartida' ? ERRORES_API.temasNoSeEditan : ERRORES_API.temasCambiaron }, { status: 409 })
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
      return NextResponse.json({ error: ERRORES_API.noPudimosCambiarLosTemasProba }, { status: 500 })
    }
  }
  if (cuerpo?.archivar !== undefined) {
    if (typeof cuerpo.archivar !== 'boolean') return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
    try {
      const cambio = await archivarMateria(viewer.id, id, cuerpo.archivar)
      if (!cambio) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
      return NextResponse.json(cambio)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
      return NextResponse.json({ error: ERRORES_API.noPudimosArchivarProbaDeNuevo }, { status: 500 })
    }
  }
  if (cuerpo?.nombre !== undefined && cuerpo.fechaExamen === undefined) {
    const nombre = nombreDeMateriaValido(cuerpo.nombre)
    if (!nombre) return NextResponse.json({ error: AUTODIDACTA.nombreInvalido }, { status: 400 })
    try {
      const cambio = await cambiarNombreDeMateria(viewer.id, id, nombre)
      if (!cambio) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
      return NextResponse.json(cambio)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
      return NextResponse.json({ error: ERRORES_API.noPudimosCambiarElNombreProba }, { status: 500 })
    }
  }
  const fecha = cuerpo?.fechaExamen
  if (!fechaDeExamenValida(fecha, new Date())) return NextResponse.json({ error: AUTODIDACTA.fechaInvalida }, { status: 400 })
  try {
    const cambio = await cambiarFechaDeExamen(viewer.id, id, fecha)
    if (!cambio) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    return NextResponse.json(cambio)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]', operation: 'PATCH' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCambiarLaFechaProba }, { status: 500 })
  }
}
