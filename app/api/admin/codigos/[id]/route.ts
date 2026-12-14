import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { activarCodigo } from '@/lib/codigos-descuento-server'
import { esIdDeLaBase } from '@/lib/id-valido'
import { ERRORES_API } from '@/lib/textos'

/** Ronda T · C1 — Activar o desactivar un código. Sólo ADMIN_EMAILS. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const id = Number((await params).id)
  const datos = z.object({ activo: z.boolean() }).safeParse(await req.json().catch(() => null))
  if (!esIdDeLaBase(id) || !datos.success) return NextResponse.json({ error: ERRORES_API.pedidoInvalido }, { status: 400 })
  try {
    const ok = await activarCodigo(id, datos.data.activo)
    if (ok === 'sin_migracion') return NextResponse.json({ error: ERRORES_API.faltaCorrerLaMigracion038 }, { status: 409 })
    if (!ok) return NextResponse.json({ error: ERRORES_API.eseCodigoNoExiste }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/codigos/[id]', operation: 'PATCH' })
    return NextResponse.json({ error: ERRORES_API.noSePudoGuardar }, { status: 500 })
  }
}
