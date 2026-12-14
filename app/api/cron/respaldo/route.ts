import { NextResponse } from 'next/server'
import { faltaParaRespaldar, pedidoAutorizado } from '@/lib/respaldo'
import { hacerRespaldo } from '@/lib/respaldo-server'
import { captureRouteFailure } from '@/lib/observability'
import { ERRORES_API } from '@/lib/textos'

/**
 * Ronda Y · Y2 — GET /api/cron/respaldo: el respaldo diario. Lo llama el cron
 * de Vercel (vercel.json) con `Authorization: Bearer <CRON_SECRET>`, que tiene
 * que ser el mismo valor que `RESPALDO_SECRETO`.
 *
 * Válvula: sin `BLOB_READ_WRITE_TOKEN` o sin `RESPALDO_SECRETO` no hace nada
 * (503, y /admin/salud dice qué falta). Sin el secreto correcto, 401. Fuera de producción
 * de Vercel (preview), 403.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: Request) {
  const faltan = faltaParaRespaldar(process.env)
  if (faltan.length > 0) return NextResponse.json({ ok: false, configurado: false, faltan }, { status: 503 })
  if (!pedidoAutorizado(req.headers.get('authorization'), process.env.RESPALDO_SECRETO?.trim())) {
    return NextResponse.json({ ok: false, error: ERRORES_API.noAutorizado }, { status: 401 })
  }
  // LS305: un preview de Vercel (con su propia base) no escribe en el Blob: el archivo del día lleva el mismo
  // nombre y `allowOverwrite` pisaría el respaldo de producción con datos de otra base.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
    return NextResponse.json({ ok: false, error: ERRORES_API.elRespaldoSoloCorreEnProduccion }, { status: 403 })
  }
  try {
    return NextResponse.json({ ok: true, ...(await hacerRespaldo()) })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/cron/respaldo', operation: 'GET' })
    return NextResponse.json({ ok: false, error: ERRORES_API.noSePudoHacerElRespaldo }, { status: 500 })
  }
}
