import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { cerrarDiagnostico, leerDiagnostico } from '@/lib/diagnostico-server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/teacher/diagnosticos/[id]/cerrar
 *
 * AD1: «Cerrar diagnóstico». Pone la fecha límite en este momento en lo que
 * siga abierto: nadie más puede rendirlo y el reporte queda como está. No borra
 * nada. Repetirla no hace nada más (`cerrados: 0`).
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const diagnosticoId = Number((await params).id)
  if (!esIdDeLaBase(diagnosticoId)) {
    return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  }

  try {
    const diagnostico = await leerDiagnostico(teacher.id, diagnosticoId)
    if (!diagnostico) return NextResponse.json({ error: 'Ese diagnóstico no es tuyo' }, { status: 404 })
    const cerrados = await cerrarDiagnostico(teacher.id, diagnostico)
    return NextResponse.json({ ok: true, cerrados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/diagnosticos/[id]/cerrar', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos cerrar el diagnóstico. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
