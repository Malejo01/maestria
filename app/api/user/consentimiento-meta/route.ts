import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getViewer } from '@/lib/auth-session'
import { guardarConsentimientoMeta } from '@/lib/hitos-server'

/**
 * AW3b · Guarda si el docente aceptó las cookies de Meta, para que la API de
 * conversiones respete su elección. Solo el propio usuario, con sesión real.
 */
const Cuerpo = z.object({ valor: z.boolean() })

export async function POST(request: Request) {
  const viewer = await getViewer()
  if (!viewer || viewer.isGuest) return NextResponse.json({ error: 'Necesitás entrar con tu cuenta' }, { status: 401 })
  const cuerpo = Cuerpo.safeParse(await request.json().catch(() => null))
  if (!cuerpo.success) return NextResponse.json({ error: 'No pudimos entender el pedido. Recargá la pantalla y probá de nuevo.' }, { status: 400 })
  await guardarConsentimientoMeta(viewer.id, cuerpo.data.valor)
  return NextResponse.json({ ok: true })
}
