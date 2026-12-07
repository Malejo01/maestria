import { sql } from '@/lib/db'
import { diaArgentino } from '@/lib/autodidacta'
import { emailDisponible } from '@/lib/ingreso-email'
import { captureRouteFailure } from '@/lib/observability'
import { urlDelSitio } from '@/lib/sitio'
import { tieneLa054 } from '@/lib/email/preferencias-server'
import { cerrarEnvio, reservarEnvio } from '@/lib/email/registro-server'
import { elCheckAceptaElTipo } from '@/lib/email/tipos-server'
import { alertaDeGastoPrendida, armarMailDeAlerta, superaElUmbral, umbralDeAlerta } from '@/lib/gasto-ia'
import { gastoDeHoy } from '@/lib/gasto-ia-server'

/**
 * BA1 · La alerta diaria de gasto de IA, a los ADMIN_EMAILS (no a docentes: no pasa por la puerta
 * del docente, que exige rol DOCENTE y preferencias). Mismas guardas: MAESTRIA_MAILS_ACTIVOS,
 * MAESTRIA_MAIL_ALERTA_GASTO, Resend, la 054 y la 065, e idempotencia por (admin, 'alerta_gasto', día).
 * Se corre dentro de /api/cron/mails-docente (sin cron nuevo). Nunca lanza.
 */

type Env = Record<string, string | undefined>

export interface ResultadoDeLaAlerta {
  estado: 'apagada' | 'bajo_el_umbral' | 'sin_destinatarios' | 'sin_migracion' | 'enviada' | 'error'
  enviados: number
  total?: number
}

export function direccionesDeAdmin(env: Env): string[] {
  return (env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean)
}

export async function correrLaAlertaDeGasto(ahora: Date, env: Env = process.env, fetchFn: typeof fetch = fetch): Promise<ResultadoDeLaAlerta> {
  if (!alertaDeGastoPrendida(env)) return { estado: 'apagada', enviados: 0 }
  try {
    if (!emailDisponible(env)) return { estado: 'apagada', enviados: 0 }
    const admins = direccionesDeAdmin(env)
    if (admins.length === 0) return { estado: 'sin_destinatarios', enviados: 0 }
    if (!(await tieneLa054()) || !(await elCheckAceptaElTipo('alerta_gasto'))) return { estado: 'sin_migracion', enviados: 0 }

    const gasto = await gastoDeHoy(ahora)
    const umbral = umbralDeAlerta(env)
    if (!superaElUmbral(gasto.total, umbral)) return { estado: 'bajo_el_umbral', enviados: 0, total: gasto.total }

    const usuarios = (await sql`SELECT id, email FROM users WHERE LOWER(email) = ANY(${admins})`) as { id: string; email: string }[]
    if (usuarios.length === 0) return { estado: 'sin_destinatarios', enviados: 0 }

    const clave = diaArgentino(ahora)
    const mail = armarMailDeAlerta(gasto, umbral, `${urlDelSitio()}/admin/embudo`)
    let enviados = 0
    for (const u of usuarios) {
      const reserva = await reservarEnvio(u.id, 'alerta_gasto', clave)
      if (reserva === null) continue // ya se mandó hoy
      try {
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.AUTH_RESEND_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${u.id}:alerta_gasto:${clave}` },
          body: JSON.stringify({ from: env.AUTH_EMAIL_FROM, to: [u.email], subject: mail.asunto, text: mail.texto, html: mail.html }),
        })
        if (!res.ok) {
          await cerrarEnvio(reserva, { estado: 'error', motivo: `resend_${res.status}` })
          continue
        }
        const cuerpo = (await res.json().catch(() => null)) as { id?: unknown } | null
        await cerrarEnvio(reserva, { estado: 'enviado', resendId: typeof cuerpo?.id === 'string' ? cuerpo.id : undefined })
        enviados++
      } catch {
        await cerrarEnvio(reserva, { estado: 'error', motivo: 'error_interno' }).catch(() => undefined)
      }
    }
    return { estado: 'enviada', enviados, total: gasto.total }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/gasto-ia-alerta-server', operation: 'correrLaAlertaDeGasto' })
    return { estado: 'error', enviados: 0 }
  }
}
