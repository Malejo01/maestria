import { NextResponse } from 'next/server'
import { produccionRealAhora } from '@/lib/email/enviar-server'
import { ahoraDelPedido } from '@/lib/mails-bienvenida'
import { correrMailsDelDocente } from '@/lib/mails-bienvenida-server'
import { correrLaAlertaDeGasto } from '@/lib/gasto-ia-alerta-server'
import { captureRouteFailure } from '@/lib/observability'
import { pedidoAutorizado } from '@/lib/respaldo'
import { ERRORES_API } from '@/lib/textos'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * GET /api/cron/mails-docente
 *
 * AI2: el cron diario de las 10 de Argentina (13:00 UTC, vercel.json). Manda el
 * mail 2 (día 2, sin materia) y el 3 (día 5, con materia y sin práctica) de la
 * bienvenida y junta los «tu alumno practicó» que quedaron del día anterior.
 * Vercel manda `Authorization: Bearer <CRON_SECRET>`.
 *
 * Sin `CRON_SECRET`, o con otro valor: 401 y no hace nada. Idempotente: cada
 * mail tiene su clave en mails_enviados, así que correrlo dos veces no repite.
 * `?ahora=<ISO>` mueve el reloj para el e2e, pero SÓLO fuera de producción real.
 * Con MAESTRIA_MAILS_ACTIVOS distinto de 1 no manda nada.
 */
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET?.trim()
  if (!pedidoAutorizado(req.headers.get('authorization'), secreto)) {
    return NextResponse.json({ ok: false, error: ERRORES_API.noAutorizado, configurado: Boolean(secreto) }, { status: 401 })
  }
  try {
    const produccionReal = await produccionRealAhora()
    const ahora = ahoraDelPedido(new URL(req.url).searchParams.get('ahora'), produccionReal, new Date())
    // BA1: la alerta de gasto de IA a los admins (apagada por defecto), aparte: no depende de los mails de docentes.
    const alerta = correrLaAlertaDeGasto(ahora).catch((error) => {
      captureRouteFailure(error, { endpoint: '/api/cron/mails-docente', operation: 'alerta_gasto' })
      return { estado: 'error' as const, enviados: 0 }
    })
    let resumen: Awaited<ReturnType<typeof correrMailsDelDocente>> | null = null
    try {
      resumen = await correrMailsDelDocente(ahora)
    } catch (error) {
      captureRouteFailure(error, { endpoint: '/api/cron/mails-docente', operation: 'correrMailsDelDocente' })
    }
    const alerta_gasto = await alerta
    if (!resumen) return NextResponse.json({ ok: false, error: ERRORES_API.noSePudieronMandarLosMails, alerta_gasto }, { status: 500 })
    if (resumen.cortadoPorTiempo) {
      captureRouteFailure(new Error(`La corrida de mails se cortó por tiempo: se revisaron ${resumen.revisados} docentes`), { endpoint: '/api/cron/mails-docente', operation: 'cortadoPorTiempo' })
    }
    return NextResponse.json({ ok: true, ...resumen, alerta_gasto })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/cron/mails-docente', operation: 'GET' })
    return NextResponse.json({ ok: false, error: ERRORES_API.noSePudieronMandarLosMails }, { status: 500 })
  }
}
