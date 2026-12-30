import { NextResponse } from 'next/server'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { crearInvitacion, miInstitucion } from '@/lib/instituciones-server'
import { leerParaQuien } from '@/lib/rotulo-de-invitacion'
import { guardarParaQuien } from '@/lib/rotulo-de-invitacion-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BC2 · POST /api/teacher/institucion/invitaciones — la coordinación genera un link de
 * invitación (un solo uso, vence a los 7 días). Devuelve el token una vez. Sin la válvula
 * MAESTRIA_INSTITUCIONES=1 la ruta no existe (404); quien no es coordinación recibe 404 también.
 */
export async function POST(req?: Request) {
  if (!institucionesActivas()) return new NextResponse(null, { status: 404 })
  const teacher = await getTeacherViewer()
  if (!teacher) return NextResponse.json({ error: INSTITUCION.errores.noAutorizado }, { status: 401 })
  // L62-6 · El rótulo es opcional y lo único que se lee del cuerpo. Se anota aparte: la invitación vale sin él.
  const paraQuien = leerParaQuien(req ? await leerCuerpoJson(req) : null)
  if (!paraQuien.ok) return NextResponse.json({ error: paraQuien.error }, { status: 400 })
  try {
    const invitacion = await crearInvitacion(teacher.id)
    if (!invitacion) return new NextResponse(null, { status: 404 })
    if (invitacion === 'tope') return NextResponse.json({ error: INSTITUCION.invitar.tope, codigo: 'tope' }, { status: 409 })
    if (paraQuien.valor && invitacion.id !== undefined) {
      const mia = await miInstitucion(teacher.id)
      if (mia) await guardarParaQuien(mia.id, invitacion.id, paraQuien.valor)
    }
    return NextResponse.json({ id: invitacion.id, token: invitacion.token, venceEl: invitacion.venceEl.toISOString() })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/teacher/institucion/invitaciones', operation: 'crear' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosInvitar }, { status: 500 })
  }
}
