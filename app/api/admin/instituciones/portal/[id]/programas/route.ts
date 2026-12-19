import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminViewer } from '@/lib/auth-session'
import { leerCuerpoJson } from '@/lib/cuerpo-json'
import { captureRouteFailure } from '@/lib/observability'
import { asignarProgramas, obtenerInstitucion } from '@/lib/portal-institucion-server'
import { ERRORES_API } from '@/lib/textos'
import { idDeLaUrl, noExiste, noSePudo, pedidoInvalido, sinMigracion } from '../../respuestas'

/** BV2 · Deja asignados al instituto exactamente estos programas (cualquier estado). PUT { programaIds: number[] }. Solo admin (404 al resto). */
export const runtime = 'nodejs'

const cuerpoValido = z.object({ programaIds: z.array(z.number().int().positive().max(2_147_483_647)).max(500) })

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
    const asignados = await asignarProgramas(id, pedido.data.programaIds)
    return NextResponse.json({ asignados })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/instituciones/portal/[id]/programas', operation: 'PUT' })
    return noSePudo()
  }
}
