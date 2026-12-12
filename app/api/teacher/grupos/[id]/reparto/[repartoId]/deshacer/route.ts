import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { deshacerReparto, leerReparto } from '@/lib/reparto-practica-server'

export const dynamic = 'force-dynamic'

/**
 * POST /api/teacher/grupos/[id]/reparto/[repartoId]/deshacer
 *
 * AD3: retira las prácticas que se mandaron hace menos de 24 h. Las que ya
 * tienen intentos se CIERRAN (no se borran: el reporte contaría sus intentos
 * sueltos en el promedio); las de más de 24 h no se tocan. Devuelve cuántas de
 * cada una.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string; repartoId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const { id, repartoId } = await params
  const reparto = Number(repartoId)
  if (!esIdDeLaBase(reparto)) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })

  try {
    const guardado = await leerReparto(teacher.id, reparto)
    if (!guardado || guardado.classroomId !== Number(id)) return NextResponse.json({ error: 'Ese reparto no es tuyo' }, { status: 404 })
    const resultado = await deshacerReparto(teacher.id, reparto)
    if (!resultado) return NextResponse.json({ error: 'Ese reparto ya se deshizo' }, { status: 409 })
    return NextResponse.json({ ok: true, ...resultado })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto/[repartoId]/deshacer', operation: 'POST' })
    return NextResponse.json(
      { error: 'No pudimos deshacer el reparto. Probá de nuevo en un momento.' },
      { status: 500 },
    )
  }
}
