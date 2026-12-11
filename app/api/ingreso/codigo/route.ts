import { NextResponse } from 'next/server'
import { emailDisponible, normalizarEmail } from '@/lib/ingreso-email'
import { ipDelPedido } from '@/lib/ip-del-pedido'
import { pedirCodigo } from '@/lib/ingreso-email-server'

/**
 * Pide un código de 6 dígitos para entrar con email. Pública (no hay sesión
 * todavía) y con la misma respuesta exista o no una cuenta con ese email.
 */
export async function POST(req: Request) {
  if (!emailDisponible()) return NextResponse.json({ error: 'no_disponible' }, { status: 404 })

  const cuerpo = (await req.json().catch(() => null)) as { email?: unknown } | null
  const email = normalizarEmail(cuerpo?.email)
  if (!email) return NextResponse.json({ error: 'email_invalido' }, { status: 400 })

  const resultado = await pedirCodigo(email, new Date(), (ipDelPedido(req.headers.get('x-forwarded-for'), req.headers.get('x-real-ip')) ?? 'desconocida'))
  if (resultado === 'limite') return NextResponse.json({ error: 'limite' }, { status: 429 })
  if (resultado === 'error') return NextResponse.json({ error: 'no_se_pudo_enviar' }, { status: 502 })
  if (resultado === 'no_disponible') return NextResponse.json({ error: 'no_disponible' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
