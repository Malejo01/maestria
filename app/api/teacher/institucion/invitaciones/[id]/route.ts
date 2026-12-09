import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { revocarInvitacion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BG2 · DELETE /api/teacher/institucion/invitaciones/[id] — la coordinación revoca una invitación
 * sin usar de SU institución. Sin MAESTRIA_INSTITUCIONES=1, 404; quien no es coordinación de la
 * institución dueña de la invitación recibe 404 también (no se distingue «no existe» de «no es tuya»).
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const { id } = await params
  const numero = /^\d{1,9}$/.test(id) ? Number(id) : 0
  try {
    const revocada = await revocarInvitacion(teacher.id, numero)
    if (!revocada) return new NextResponse(null, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/invitaciones/[id]', operation: 'revocar' })
    return NextResponse.json({ error: INSTITUCION.gestion.pendientes.error }, { status: 500 })
  }
}
