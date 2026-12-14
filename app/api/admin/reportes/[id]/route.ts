import { NextResponse } from 'next/server'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { mensajeDelAdmin, nombreDePila } from '@/lib/avisos-de-reporte'
import { esEstadoDeReporte } from '@/lib/reportes'
import { cambiarEstadoDeReporte } from '@/lib/reportes-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** PATCH /api/admin/reportes/[id] — { estado: 'nuevo' | 'visto' | 'resuelto', mensaje? }. Sólo admin. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })

  const id = Number((await params).id)
  if (!esIdDeLaBase(id)) return NextResponse.json({ error: ERRORES_API.idInvalido }, { status: 400 })

  const cuerpo = (await req.json().catch(() => null)) as { estado?: unknown; mensaje?: unknown } | null
  if (!esEstadoDeReporte(cuerpo?.estado)) return NextResponse.json({ error: ERRORES_API.estadoInvalido }, { status: 400 })

  try {
    // N1: al resolver, el mensaje opcional para quien reportó y quién lo firma.
    const cambiado = await cambiarEstadoDeReporte(id, cuerpo.estado, {
      mensaje: mensajeDelAdmin(cuerpo.mensaje),
      respondidoPor: nombreDePila(admin.displayName),
    })
    if (!cambiado) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/reportes/[id]', operation: 'PATCH' })
    return NextResponse.json({ error: ERRORES_API.noSePudoCambiarElEstado }, { status: 500 })
  }
}
