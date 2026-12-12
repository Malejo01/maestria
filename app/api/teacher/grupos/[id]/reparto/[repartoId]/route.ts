import { NextResponse } from 'next/server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { getTeacherViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { leerReparto } from '@/lib/reparto-practica-server'

export const dynamic = 'force-dynamic'

/** GET /api/teacher/grupos/[id]/reparto/[repartoId] — AD3: el reparto y el estado de cada práctica. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; repartoId: string }> }) {
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: 'Esto es solo para docentes. Entrá con tu cuenta de docente.' }, { status: 403 })
  const { id, repartoId } = await params
  const reparto = Number(repartoId)
  if (!esIdDeLaBase(reparto)) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  try {
    const guardado = await leerReparto(teacher.id, reparto)
    if (!guardado || guardado.classroomId !== Number(id)) return NextResponse.json({ error: 'Ese reparto no es tuyo' }, { status: 404 })
    return NextResponse.json({ reparto: guardado })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/grupos/[id]/reparto/[repartoId]', operation: 'GET' })
    return NextResponse.json({ error: 'No pudimos leer el reparto. Probá de nuevo en un momento.' }, { status: 500 })
  }
}
