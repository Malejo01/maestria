import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { crearInvitacionDelAdmin } from '@/lib/instituciones-admin-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'
import { idDeLaUrl } from '../../respuestas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

/**
 * CW1 · POST /api/admin/instituciones/portal/[id]/invitaciones — el admin genera un link de invitación para un instituto del
 * portal. Devuelve `{ id, token, venceEl }` UNA vez; el token no va a ningún log ni a Sentry. Sin MAESTRIA_INSTITUCIONES=1 o sin
 * ser admin, 404 antes de leer nada. 409 con el tope de 20 vigentes; 404 si el instituto no existe o no tiene slug.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!institucionesActivas()) return noEncontrado()
  const admin = await getAdminViewer()
  if (!admin) return new NextResponse(null, { status: 404 })
  const id = idDeLaUrl((await params).id)
  if (id === null) return noEncontrado()
  try {
    const r = await crearInvitacionDelAdmin(id, admin.id)
    if (!r.ok) {
      if (r.motivo === 'tope') return NextResponse.json({ error: INSTITUCION.invitar.tope }, { status: 409 })
      return noEncontrado()
    }
    return NextResponse.json({ id: r.id, token: r.token, venceEl: r.venceEl.toISOString() })
  } catch (error) {
    // Sin el token: el error es de la base y no lo lleva.
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]/invitaciones', operation: 'crear' })
    return NextResponse.json({ error: INSTITUCION.errores.noPudimosInvitar }, { status: 500 })
  }
}
