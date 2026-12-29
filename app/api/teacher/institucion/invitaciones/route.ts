import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { crearInvitacion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BC2 · POST /api/teacher/institucion/invitaciones — la coordinación genera un link de
 * invitación (un solo uso, vence a los 7 días). Devuelve el token una vez. Sin la válvula
 * MAESTRIA_INSTITUCIONES=1 la ruta no existe (404); quien no es coordinación recibe 404 también.
 */
export async function POST() {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  try {
    const invitacion = await crearInvitacion(teacher.id)
    if (!invitacion) return new NextResponse(null, { status: 404 })
    if (invitacion === 'tope') return NextResponse.json({ error: INSTITUCION.invitar.tope, codigo: 'tope' }, { status: 409 })
    return NextResponse.json({ id: invitacion.id, token: invitacion.token, venceEl: invitacion.venceEl.toISOString() })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/invitaciones', operation: 'crear' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosInvitar }, { status: 500 })
  }
}
