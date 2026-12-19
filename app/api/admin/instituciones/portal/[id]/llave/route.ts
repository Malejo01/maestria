import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminViewer } from '@/lib/auth-session'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { captureRouteFailure } from '@/lib/observability'
import { cambiarPortal, obtenerInstitucion } from '@/lib/portal-institucion-server'
import { ADMIN_INSTITUCIONES as T, ERRORES_API } from '@/lib/textos'
import { idDeLaUrl, noExiste, noSePudo, pedidoInvalido, sinMigracion } from '../../respuestas'

/** BV2 · Prende o apaga el portal de un instituto. PUT { activo: boolean }. Para prenderlo hace falta el slug. Solo admin (404 al resto). */
export const runtime = 'nodejs'

const cuerpoValido = z.object({ activo: z.boolean() })

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminViewer())) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const id = idDeLaUrl((await params).id)
  if (id === null) return noExiste()
  const pedido = cuerpoValido.safeParse(await leerCuerpoJson(req))
  if (!pedido.success) return pedidoInvalido()
  try {
    const inst = await obtenerInstitucion(id)
    if (inst === 'sin_migracion') return sinMigracion()
    if (!inst) return noExiste()
    if (pedido.data.activo && !inst.slug) return NextResponse.json({ error: T.errores.sinSlug }, { status: 409 })
    const ok = await cambiarPortal(id, pedido.data.activo)
    if (!ok) return noExiste()
    return NextResponse.json({ portalActivo: pedido.data.activo })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]/llave', operation: 'PUT' })
    return noSePudo()
  }
}
