import { NextResponse } from 'next/server'
import { idDeLaBaseDeRuta } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { resultadoDeExamenValido } from '@/lib/resultados-de-examen'
import { guardarResultadoDeExamen } from '@/lib/resultados-de-examen-server'
import { guardarResultadoDelPortal } from '@/lib/como-te-fue-portal-server'
import { viewerParaMateriaDe } from '@/lib/portal-materia-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * COM6a · «¿Cómo te fue en la mesa?»: guarda cuál de los tres botones tocó la dueña de la materia.
 * POST { resultado: 'aprobe' | 'no_aprobe' | 'no_rendi' } → { ok, guardada }. Una fila por turno: repetirlo cambia la respuesta.
 * Una cuenta: sobre su materia (ajena: 404). COM6b · Un invitado: solo sobre su materia del portal (`viewerParaMateriaDe`, como los otros
 * caminos que se le abren; cualquier otra: 401) y el turno es la última mesa terminada del calendario del instituto, que decide el
 * servidor. Sin la 082 (o, en el portal, sin mesa terminada): 200 con `guardada: false`, sin escribir.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const quien = await viewerParaMateriaDe(await getViewer(), Number((await params).id))
  if (!quien) return NextResponse.json({ error: ERRORES_API.necesitasEntrar }, { status: 401 })
  const { viewer } = quien
  const id = idDeLaBaseDeRuta((await params).id)
  if (!id) return NextResponse.json({ error: ERRORES_API.noReconocemosLaMateria }, { status: 400 })
  const resultado = resultadoDeExamenValido(await req.json().catch(() => null))
  if (!resultado) return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  try {
    const r = quien.portal ? await guardarResultadoDelPortal(viewer.id, id, resultado) : await guardarResultadoDeExamen(viewer.id, id, resultado)
    if (r === 'ajena') return NextResponse.json({ error: ERRORES_API.materiaNoEncontrada }, { status: 404 })
    return NextResponse.json({ ok: true, guardada: r === 'ok' })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/autodidacta/[id]/como-te-fue', operation: 'POST' })
    return NextResponse.json({ error: ERRORES_API.noPudimosGuardarElCambio }, { status: 500 })
  }
}
