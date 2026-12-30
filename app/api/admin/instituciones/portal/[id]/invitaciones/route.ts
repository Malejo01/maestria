import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { institucionesActivas } from '@/lib/instituciones'
import { crearInvitacionDeCoordinacion } from '@/lib/invitacion-de-coordinacion-server'
import { crearInvitacionDelAdmin } from '@/lib/instituciones-admin-server'
import { leerParaQuien } from '@/lib/rotulo-de-invitacion'
import { guardarParaQuien } from '@/lib/rotulo-de-invitacion-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'
import { idDeLaUrl, pedidoInvalido } from '../../respuestas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

/**
 * CW1 · POST /api/admin/instituciones/portal/[id]/invitaciones — el admin genera un link de invitación para un instituto del
 * portal. Devuelve `{ id, token, venceEl }` UNA vez; el token no va a ningún log ni a Sentry. Sin MAESTRIA_INSTITUCIONES=1 o sin
 * ser admin, 404 antes de leer nada. 409 con el tope de 20 vigentes; 404 si el instituto no existe o no tiene slug.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!institucionesActivas()) return noEncontrado()
  const admin = await getAdminViewer()
  if (!admin) return new NextResponse(null, { status: 404 })
  const id = idDeLaUrl((await params).id)
  if (id === null) return noEncontrado()
  // L57 (C681) · Sin cuerpo, de docente como siempre. Se leen `rol` y, con la 094, el rótulo (L62-6).
  const cuerpo = await leerCuerpoJson(req)
  const rol = cuerpo?.rol ?? 'docente'
  if (rol !== 'docente' && rol !== 'coordinacion') return pedidoInvalido()
  const paraQuien = leerParaQuien(cuerpo)
  if (!paraQuien.ok) return NextResponse.json({ error: paraQuien.error }, { status: 400 })
  try {
    const r = rol === 'coordinacion' ? await crearInvitacionDeCoordinacion(id, admin.id) : await crearInvitacionDelAdmin(id, admin.id)
    if (!r.ok) {
      if (r.motivo === 'ya_tiene') return NextResponse.json({ error: INSTITUCION.invitar.yaTieneCoordinacion, codigo: 'ya_tiene_coordinacion' }, { status: 409 })
      if (r.motivo === 'tope') return NextResponse.json({ error: INSTITUCION.invitar.tope, codigo: 'tope' }, { status: 409 })
      return noEncontrado()
    }
    if (paraQuien.valor && r.id !== undefined) await guardarParaQuien(id, r.id, paraQuien.valor)
    return NextResponse.json({ id: r.id, token: r.token, venceEl: r.venceEl.toISOString() })
  } catch (error) {
    // Sin el token: el error es de la base y no lo lleva.
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]/invitaciones', operation: 'crear' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosInvitar }, { status: 500 })
  }
}
