import { sql } from '@/lib/db'
import { destinatarioPermitido } from '@/lib/ingreso-email'
import { emailDisponible } from '@/lib/ingreso-email'
import { ESPERA_MAXIMA_A_RESEND_MS, produccionRealAhora } from '@/lib/email/enviar-server'
import { captureRouteFailure } from '@/lib/observability'
import { urlDelSitio } from '@/lib/sitio'
import { tieneLa054 } from '@/lib/email/preferencias-server'
import { cerrarEnvio, reservarEnvio } from '@/lib/email/registro-server'
import { elCheckAceptaElTipo } from '@/lib/email/tipos-server'
import { alertaDeGastoPrendida, armarMailDeAlerta, superaElUmbral, umbralDeAlerta } from '@/lib/gasto-ia'
import { diaDeAyer, gastoDeAyer } from '@/lib/gasto-ia-server'

/**
 * BA1 · La alerta diaria del gasto de IA del DÍA ARGENTINO ANTERIOR (ya cerrado: el cron corre a las 10), a los ADMIN_EMAILS (no a docentes: no pasa por la puerta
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

    const gasto = await gastoDeAyer(ahora)
    const umbral = umbralDeAlerta(env)
    if (!superaElUmbral(gasto.total, umbral)) return { estado: 'bajo_el_umbral', enviados: 0, total: gasto.total }

    // Sólo cuentas con el email verificado (o de Google), y sólo a destinatarios que la puerta deja pasar en este entorno.
    const produccionReal = await produccionRealAhora(env)
    const candidatos = (await sql`
      SELECT u.id, u.email FROM users u
      WHERE LOWER(u.email) = ANY(${admins})
        AND (u.email_verified IS NOT NULL OR EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = u.id AND a.provider = 'google'))
    `) as { id: string; email: string }[]
    const usuarios = candidatos.filter((u) => destinatarioPermitido(u.email, { produccionReal, adminEmails: env.ADMIN_EMAILS }))
    if (usuarios.length === 0) return { estado: 'sin_destinatarios', enviados: 0 }

    const clave = diaDeAyer(ahora) // el día evaluado: una alerta por día cerrado
    const mail = armarMailDeAlerta(gasto, umbral, `${urlDelSitio()}/admin/embudo`)
    let enviados = 0
    for (const u of usuarios) {
      const reserva = await reservarEnvio(u.id, 'alerta_gasto', clave)
      if (reserva === null) continue // ya se mandó para ese día
      try {
        const res = await fetchFn('https://api.resend.com/emails', {
          method: 'POST',
          signal: AbortSignal.timeout(ESPERA_MAXIMA_A_RESEND_MS), // LS375: un Resend que no contesta no cuelga el cron hasta el límite de la función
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
      } catch (error) {
        await cerrarEnvio(reserva, { estado: 'error', motivo: 'error_interno' }).catch(() => undefined)
        // LS318: la alerta de gasto que no salió es justo la que nadie va a echar de menos: se avisa.
        captureRouteFailure(error, { endpoint: 'lib/gasto-ia-alerta-server', operation: 'enviar_alerta' })
      }
    }
    return { estado: 'enviada', enviados, total: gasto.total }
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'lib/gasto-ia-alerta-server', operation: 'correrLaAlertaDeGasto' })
    return { estado: 'error', enviados: 0 }
  }
}
