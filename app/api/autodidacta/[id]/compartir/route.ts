import { NextResponse } from 'next/server'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { yaRespondio } from '@/lib/progreso-compartido'
import { cambiarConsentimiento, leerConsentimiento } from '@/lib/progreso-compartido-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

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
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const id = await leerId(params)
  if (!id) return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  try {
    const c = await leerConsentimiento(viewer.id, id)
    if (!c) return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    // BZ2 · Con los cursos disponibles, en una materia de un curso o de un programa de un instituto esta casilla (hacia el admin) no se
    // muestra: la del curso va por /api/autodidacta/[id]/curso, con el texto que nombra a la docente.
    if (c.ocultaLaCasillaDeBR3) return NextResponse.json({ deProgramaCompartido: false, compartir: false, respondio: false })
    return NextResponse.json({ deProgramaCompartido: c.deProgramaCompartido, compartir: c.vigente, respondio: yaRespondio(c) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/compartir', operation: 'GET' })
    return NextResponse.json({ error: ERRORES_API.noPudimosCargarLosDatos }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const id = await leerId(params)
  if (!id) return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  const cuerpo = (await req.json().catch(() => null)) as { compartir?: unknown } | null
  if (typeof cuerpo?.compartir !== 'boolean') return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  try {
    const r = await cambiarConsentimiento(viewer.id, id, cuerpo.compartir)
    if (r === 'ajena') return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    if (r === 'sin_programa') return NextResponse.json({ error: ERRORES_API.estaMateriaNoVieneDeUn }, { status: 409 })
    // BZ1 · La materia está en un curso: su consentimiento es hacia la docente del curso y no se cambia por acá.
    if (r === 'en_curso') return NextResponse.json({ error: ERRORES_API.estaMateriaEstaEnUnCurso }, { status: 409 })
    if (r === 'sin_migracion') return NextResponse.json({ error: ERRORES_API.estaFuncionTodaviaNoEstaDisponible }, { status: 409 })
    return NextResponse.json({ deProgramaCompartido: true, compartir: r.vigente })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/compartir', operation: 'PUT' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
