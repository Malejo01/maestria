import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { puedeSumarseComoDocente, unirseConInvitacion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BC2 · POST /api/teacher/institucion/unirse { token } — un docente acepta una invitación.
 * Sin la válvula MAESTRIA_INSTITUCIONES=1, 404. Un link vencido, usado o inventado da 410
 * sin decir cuál de los tres es.
 * CW2 · Sirve también a una docente que todavía no eligió rol (la cuenta recién creada con el link): se
 * pide sesión de cuenta (no invitado) cuyo rol en la base sea DOCENTE o NULL; una de alumno da 401. El rol
 * se completa en la misma sentencia que gasta el token, no por /api/user/profile. La respuesta suma
 * `cursos`: si el instituto tiene cursos disponibles (si falla preguntarlo, false).
 */
export async function POST(req: Request) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getViewer()
  if (!teacher || teacher.isGuest) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { token?: unknown } | null
  const token = typeof cuerpo?.token === 'string' ? cuerpo.token : ''
  try {
    if (!(await puedeSumarseComoDocente(teacher.id))) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
    const resultado = await unirseConInvitacion(teacher.id, token)
    if (resultado.ok) {
      const cursos = await cursosDisponibles().catch(() => false)
      return NextResponse.json({ institucion: resultado.institucion, cursos })
    }
    if (resultado.motivo === 'apagado') return new NextResponse(null, { status: 404 })
    if (resultado.motivo === 'ya_integra') return NextResponse.json({ error: 'ya_integra' }, { status: 409 })
    return NextResponse.json({ error: 'invalida' }, { status: 410 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/unirse', operation: 'unirse' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosSumar }, { status: 500 })
  }
}
