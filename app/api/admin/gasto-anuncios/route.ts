import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAdminViewer } from '@/lib/auth-session'
import { captureRouteFailure } from '@/lib/observability'
import { CANALES } from '@/lib/origen'
import { CAMPANA_MAX, normalizarCampanaDelGasto, semanaDelGasto } from '@/lib/embudo-hitos'
import { guardarGasto, quitarGasto } from '@/lib/embudo-hitos-server'
import { EMBUDO_HITOS as T, ERRORES_API } from '@/lib/textos'

/**
 * POST /api/admin/gasto-anuncios — { semana, canal, campana?, montoArs }
 *
 * AW2: el gasto en anuncios de una semana (cualquier día de la semana: se
 * guarda en su lunes). Reemplaza el monto si ya había uno para esa semana,
 * canal y campaña. Sólo ADMIN_EMAILS; para el resto, 404 (igual que el resto de /api/admin).
 */
const esquema = z.object({
  semana: z.string(),
  canal: z.enum(CANALES),
  campana: z.string().max(CAMPANA_MAX).optional().nullable(),
  montoArs: z.number().finite().min(0).max(1_000_000_000),
})

export async function POST(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const datos = esquema.safeParse(await req.json().catch(() => null))
  const semana = datos.success ? semanaDelGasto(datos.data.semana) : null
  const campana = datos.success ? normalizarCampanaDelGasto(datos.data.campana) : null
  if (!datos.success || semana === null || campana === null) {
    return NextResponse.json({ error: T.gasto.errores.pedido }, { status: 400 })
  }
  try {
    const resultado = await guardarGasto({
      semana,
      canal: datos.data.canal,
      campana,
      montoArs: Math.round(datos.data.montoArs * 100) / 100,
      cargadoPor: admin.email ?? admin.displayName,
    })
    if (resultado === 'sin_la_064') return NextResponse.json({ error: T.gasto.errores.sinLa064 }, { status: 409 })
    return NextResponse.json({ ok: true, semana, campana })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/gasto-anuncios', operation: 'POST' })
    return NextResponse.json({ error: T.gasto.errores.fallo }, { status: 500 })
  }
}

/**
 * DELETE /api/admin/gasto-anuncios — { semana, canal, campana? }: quita esa fila
 * (clave primaria: semana × canal × campaña). Mismo control de admin que el POST.
 */
const esquemaQuitar = z.object({
  semana: z.string(),
  canal: z.enum(CANALES),
  campana: z.string().max(CAMPANA_MAX).optional().nullable(),
})

export async function DELETE(req: Request) {
  const admin = await getAdminViewer()
  if (!admin) return NextResponse.json({ error: ERRORES_API.noEncontrado }, { status: 404 })
  const datos = esquemaQuitar.safeParse(await req.json().catch(() => null))
  const semana = datos.success ? semanaDelGasto(datos.data.semana) : null
  const campana = datos.success ? normalizarCampanaDelGasto(datos.data.campana) : null
  if (!datos.success || semana === null || campana === null) {
    return NextResponse.json({ error: T.gasto.errores.falloQuitar }, { status: 400 })
  }
  try {
    const resultado = await quitarGasto({ semana, canal: datos.data.canal, campana })
    if (resultado === 'sin_la_064') return NextResponse.json({ error: T.gasto.errores.sinLa064 }, { status: 409 })
    return NextResponse.json({ ok: true, quitado: resultado === 'ok' })
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/api/admin/gasto-anuncios', operation: 'DELETE' })
    return NextResponse.json({ error: T.gasto.errores.falloQuitar }, { status: 500 })
  }
}
