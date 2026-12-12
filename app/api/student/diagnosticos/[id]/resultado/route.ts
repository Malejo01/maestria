import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerResultadoParaElAlumno } from '@/lib/diagnostico-alumno-server'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * GET /api/student/diagnosticos/[id]/resultado
 *
 * AO2: el resultado del diagnóstico del propio alumno. `[id]` es el id de la
 * TAREA (la asignación) que el alumno ve en «Mis tareas»: es lo único del
 * diagnóstico que le llega.
 *
 * - Abierto (o por aprobar): `{ cerrado: false }` y nada más. Ni temas ni nada derivado.
 * - Cerrado: `{ cerrado: true, bien, aReforzar, practicables }`, sin nota, porcentaje ni aciertos.
 * - Lo de otro alumno, una tarea que no es diagnóstico o que no es suya: 404.
 * Invitados incluidos (`getViewer()`); siempre con el id del viewer.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const viewer = await getViewer()
  if (!viewer) return NextResponse.json({ error: ERRORES_API.necesitasEntrarCorto }, { status: 401 })
  const asignacionId = Number((await params).id)
  if (!esIdDeLaBase(asignacionId)) {
    return NextResponse.json({ error: ERRORES_API.pedidoIlegible }, { status: 400 })
  }
  try {
    const resultado = await leerResultadoParaElAlumno(viewer.id, asignacionId)
    if (resultado.estado === 'no_es_tuyo') return NextResponse.json({ error: 'No encontramos ese diagnóstico' }, { status: 404 })
    if (resultado.estado === 'abierto') return NextResponse.json({ cerrado: false })
    const { estado: _estado, ...lectura } = resultado
    return NextResponse.json({ cerrado: true, ...lectura })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/student/diagnosticos/[id]/resultado', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer el resultado. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
