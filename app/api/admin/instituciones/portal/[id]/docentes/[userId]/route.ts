import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { esIdDeTexto } from '@/lib/id-valido'
import { institucionesActivas } from '@/lib/instituciones'
import { quitarDocenteComoAdmin } from '@/lib/instituciones-server'
import { captureRouteFailure } from '@/lib/observability'
import { INSTITUCION } from '@/lib/textos'
import { idDeLaUrl } from '../../../respuestas'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const noEncontrado = () => new NextResponse(null, { status: 404 })

/**
 * L59 (O1) · DELETE /api/admin/instituciones/portal/[id]/docentes/[userId] — el admin quita a un docente de ese instituto y se
 * cierran sus cursos (lo mismo que la coordinación). 204, 409 si es la coordinación, o 404 (sin variable, sin ser admin, id
 * inválido o de otro instituto).
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string; userId: string }> }) {
  if (!institucionesActivas()) return noEncontrado()
  if (!(await getAdminViewer())) return new NextResponse(null, { status: 404 })
  const p = await params
  const id = idDeLaUrl(p.id)
  if (id === null || !esIdDeTexto(p.userId)) return noEncontrado()
  try {
    const resultado = await quitarDocenteComoAdmin(id, p.userId)
    if (resultado === 'no_existe') return noEncontrado()
    if (resultado === 'no_permitido') return NextResponse.json({ error: INSTITUCION.gestion.docentes.noSePuede }, { status: 409 })
    return new NextResponse(null, { status: 204 })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]/docentes/[userId]', operation: 'quitar' })
    return NextResponse.json({ error: INSTITUCION.gestion.docentes.error }, { status: 500 })
  }
}
