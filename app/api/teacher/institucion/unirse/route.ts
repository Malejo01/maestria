import { NextResponse } from 'next/server'
import { getViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { cursosDisponibles } from '@/lib/cursos-institucion-server'
import { institucionDeLaInvitacion, puedeSumarseComoDocente, rolDeLaCuenta, unirseConInvitacion } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'
import { borrarParaQuienDeLaUsada } from '@/lib/rotulo-de-invitacion-server'

export const dynamic = 'force-dynamic'

const cuentaDeAlumno = () => NextResponse.json({ error: 'cuenta_de_alumno' }, { status: 403 })
const invalida = () => NextResponse.json({ error: 'invalida' }, { status: 410 })

/**
 * BC2 · POST /api/teacher/institucion/unirse { token } — un docente acepta una invitación.
 * Sin la válvula MAESTRIA_INSTITUCIONES=1, 404. Un link vencido, usado o inventado da 410
 * sin decir cuál de los tres es.
 * CW2 · Sirve también a una docente que todavía no eligió rol (la cuenta recién creada con el link): se
 * pide sesión de cuenta (no invitado) cuyo rol en la base sea DOCENTE o NULL. El rol
 * se completa en la misma sentencia que gasta el token, no por /api/user/profile. La respuesta suma
 * `cursos`: si el instituto tiene cursos disponibles (si falla preguntarlo, false).
 * L10-2 · Una cuenta de alumno con la invitación vigente recibe 403 `cuenta_de_alumno` (con el link malo, 410):
 * la pantalla le dice cómo seguir. No se le cambia el rol ni se gasta el token.
 */
export async function POST(req: Request) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getViewer()
  if (!teacher || teacher.isGuest) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  const cuerpo = (await req.json().catch(() => null)) as { token?: unknown } | null
  const token = typeof cuerpo?.token === 'string' ? cuerpo.token : ''
  try {
    if (!(await puedeSumarseComoDocente(teacher.id))) {
      if ((await rolDeLaCuenta(teacher.id)) !== 'ALUMNO') return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
      return (await institucionDeLaInvitacion(token)) ? cuentaDeAlumno() : invalida()
    }
    const resultado = await unirseConInvitacion(teacher.id, token)
    if (resultado.ok) {
      // L62-6 · El rótulo puede nombrar a una persona: no sobrevive a la invitación. Nunca rompe la aceptación.
      await borrarParaQuienDeLaUsada(token)
      const cursos = await cursosDisponibles().catch(() => false)
      return NextResponse.json({ institucion: resultado.institucion, cursos, ...(resultado.coordinacion ? { coordinacion: true } : {}) })
    }
    if (resultado.motivo === 'apagado') return new NextResponse(null, { status: 404 })
    if (resultado.motivo === 'ya_integra') return NextResponse.json({ error: 'ya_integra' }, { status: 409 })
    if (resultado.motivo === 'cuenta_de_alumno') return cuentaDeAlumno()
    if (resultado.motivo === 'ya_tiene_coordinacion') return NextResponse.json({ error: 'ya_tiene_coordinacion' }, { status: 409 })
    return invalida()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/unirse', operation: 'unirse' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosSumar }, { status: 500 })
  }
}
