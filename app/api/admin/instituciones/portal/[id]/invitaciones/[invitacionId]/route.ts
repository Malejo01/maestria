import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { revocarInvitacionDelInstituto } from '@/lib/instituciones-admin-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'
import { idDeLaUrl } from '../../../respuestas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

/**
 * CW1 · DELETE /api/admin/instituciones/portal/[id]/invitaciones/[invitacionId] — el admin revoca una invitación sin usar de
 * ese instituto. 204, o 404 (sin variable, sin ser admin, id inválido, ya usada o de otro instituto).
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; invitacionId: string }> }) {
  if (!institucionesActivas()) return noEncontrado()
  if (!(await getAdminViewer())) return new NextResponse(null, { status: 404 })
  const p = await params
  const id = idDeLaUrl(p.id)
  const invitacionId = idDeLaUrl(p.invitacionId)
  if (id === null || invitacionId === null) return noEncontrado()
  try {
    const revocada = await revocarInvitacionDelInstituto(id, invitacionId)
    return revocada ? new NextResponse(null, { status: 204 }) : noEncontrado()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]/invitaciones/[invitacionId]', operation: 'revocar' })
    return NextResponse.json({ error: INSTITUCION.gestion.pendientes.error }, { status: 500 })
  }
}
