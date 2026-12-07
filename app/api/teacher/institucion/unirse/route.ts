import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { unirseConInvitacion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BC2 · POST /api/teacher/institucion/unirse { token } — un docente acepta una invitación.
 * Sin la válvula MAESTRIA_INSTITUCIONES=1, 404. Un link vencido, usado o inventado da 410
 * sin decir cuál de los tres es.
 */
export async function POST(req: Request) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { token?: unknown } | null
  const token = typeof cuerpo?.token === 'string' ? cuerpo.token : ''
  try {
    const resultado = await unirseConInvitacion(teacher.id, token)
    if (resultado.ok) return NextResponse.json({ institucion: resultado.institucion })
    if (resultado.motivo === 'apagado') return new NextResponse(null, { status: 404 })
    if (resultado.motivo === 'ya_integra') return NextResponse.json({ error: 'ya_integra' }, { status: 409 })
    return NextResponse.json({ error: 'invalida' }, { status: 410 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/unirse', operation: 'unirse' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosSumar }, { status: 500 })
  }
}
