import { sql } from '@/lib/db'
import { esDocenteDePrueba } from '@/lib/aviso-semanal'
import { DESTINATARIO_DE_PRUEBA, destinatarioPermitido, emailDisponible, esProduccionReal } from '@/lib/ingreso-email'
import { captureRouteFailure } from '@/lib/observability'
import { firmarBaja, urlDeBaja, urlDeBajaUnClic } from '@/lib/email/baja'
import type { Plantilla } from '@/lib/email/plantillas'
import { leerPreferencias, tieneLa054 } from '@/lib/email/preferencias-server'
import { cerrarEnvio, reservarEnvio } from '@/lib/email/registro-server'
import { elCheckAceptaElTipo } from '@/lib/email/tipos-server'
import { preferenciaDe, quiereRecibir, type TipoDeMail } from '@/lib/email/tipos'

/**
 * Tanda AI · AI1: LA puerta por la que sale todo mail al docente.
 *
 * Nada sale si no pasa los ocho pasos, en este orden. Nunca lanza: devuelve el
 * estado. Nunca loguea el email completo ni la clave.
 *
 *  1. MAESTRIA_MAILS_ACTIVOS === '1' (se prende a mano; sin eso, omitido sin registrar).
 *  2. Resend configurado (AUTH_RESEND_KEY + AUTH_EMAIL_FROM).
 *  3. La migración 054 (la válvula).
 *  4. La preferencia de ese tipo está activa y no hay baja total.
 *  5. Email verificado: existe, `email_verified` o cuenta de Google, y no es `.invalid`.
 *  6. Destinatario permitido fuera de producción real (sólo delivered@resend.dev o ADMIN_EMAILS).
 *     Excepción para los e2e: un docente de prueba con MAESTRIA_MAILS_DESTINO_PRUEBA=delivered@resend.dev
 *     va a esa dirección y saltea los pasos 5 y 6 (su dirección real nunca se usa).
 *  7. Idempotencia: la fila de mails_enviados se reserva ANTES de mandar.
 *  8. Resend, con List-Unsubscribe de un clic; se anota el resultado.
 *
 * Las omisiones de los pasos 1 a 6 no se registran: no ocupan la clave, así que
 * si el docente prende el interruptor o verifica su email, el mail todavía sale.
 */

type Env = Record<string, string | undefined>

export type MotivoDeOmision =
  | 'apagado'
  | 'sin_resend'
  | 'sin_migracion'
  | 'preferencia_apagada'
  | 'baja_total'
  | 'sin_docente'
  | 'sin_email'
  | 'email_sin_verificar'
  | 'email_invalido'
  | 'destinatario_no_permitido'
  | 'ya_enviado'
  | 'error_resend'
  | 'error_interno'

export interface ResultadoDeEnvio {
  estado: 'enviado' | 'omitido' | 'error'
  motivo?: MotivoDeOmision
  resendId?: string
}

export interface PedidoDeMail {
  userId: string
  tipo: TipoDeMail
  /** Identifica el envío dentro de su tipo (ej. 'unico', o el día). Con la misma clave no se manda dos veces. */
  clave: string
  /** Arma el mail con lo que sólo la puerta sabe: el primer nombre y el link de baja. */
  armar: (contexto: { nombre: string | null; urlDeBaja: string }) => Plantilla | Promise<Plantilla>
}

export interface Dependencias {
  env?: Env
  ahora?: Date
  fetchFn?: typeof fetch
}

export async function entornoDeLaBase(): Promise<string | null> {
  try {
    const rows = (await sql`SELECT environment FROM deployment_env LIMIT 1`) as { environment: string }[]
    return rows[0]?.environment ?? null
  } catch {
    return null
  }
}

/**
 * «Producción real» para los mails: NODE_ENV production, un deploy de producción
 * (un preview de Vercel con la base de producción NO lo es: VERCEL_ENV debe faltar
 * o ser 'production') y una base que se declara de verdad, no staging. Si la base
 * no contesta (null) NO se asume producción: lo conservador es mandar a menos gente.
 */
export function produccionRealParaMails(env: Env, entornoDeLaBase: string | null): boolean {
  if (entornoDeLaBase === null) return false
  if (env.VERCEL_ENV && env.VERCEL_ENV !== 'production') return false
  return esProduccionReal(env.NODE_ENV, entornoDeLaBase)
}

export async function produccionRealAhora(env: Env = process.env): Promise<boolean> {
  return produccionRealParaMails(env, await entornoDeLaBase())
}

interface FilaDelDocente {
  email: string | null
  name: string | null
  verificado: boolean
  google: boolean
  ejemplo: boolean
}

async function leerDocente(userId: string): Promise<FilaDelDocente | null> {
  const filas = (await sql`
    SELECT u.email, u.name,
           (u.email_verified IS NOT NULL) AS verificado,
           EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = u.id AND a.provider = 'google') AS google,
           COALESCE((to_jsonb(u) ->> 'ejemplo')::boolean, false) AS ejemplo
    FROM users u
    WHERE u.id = ${userId} AND u.role = 'DOCENTE'
    LIMIT 1
  `) as FilaDelDocente[]
  return filas[0] ?? null
}

const omitido = (motivo: MotivoDeOmision): ResultadoDeEnvio => ({ estado: 'omitido', motivo })

export async function enviarMailAlDocente(pedido: PedidoDeMail, deps: Dependencias = {}): Promise<ResultadoDeEnvio> {
  const env = deps.env ?? process.env
  const fetchFn = deps.fetchFn ?? fetch
  const { userId, tipo, clave } = pedido
  let reserva: number | null = null
  try {
    // 1 · apagado por defecto
    if (env.MAESTRIA_MAILS_ACTIVOS !== '1') return omitido('apagado')
    // 2 · Resend configurado
    if (!emailDisponible(env)) return omitido('sin_resend')
    // 3 · la migración
    if (!(await tieneLa054())) return omitido('sin_migracion')
    // 3b · AY: los tipos nuevos esperan a la 065 (que amplía el CHECK de `tipo`)
    if (!(await elCheckAceptaElTipo(tipo))) return omitido('sin_migracion')

    // 4 · preferencias
    const decision = quiereRecibir(await leerPreferencias(userId), tipo)
    if (decision !== 'si') return omitido(decision)

    const docente = await leerDocente(userId)
    if (!docente) return omitido('sin_docente')

    const produccionReal = produccionRealParaMails(env, await entornoDeLaBase())
    const destinoDePrueba = env.MAESTRIA_MAILS_DESTINO_PRUEBA?.trim().toLowerCase() === DESTINATARIO_DE_PRUEBA
    const redirigir = !produccionReal && destinoDePrueba && esDocenteDePrueba({ id: userId, nombre: docente.name, ejemplo: docente.ejemplo })

    let destinatario: string
    if (redirigir) {
      destinatario = DESTINATARIO_DE_PRUEBA
    } else {
      // 5 · email verificado
      const email = docente.email?.trim().toLowerCase() ?? ''
      if (!email) return omitido('sin_email')
      if (!docente.verificado && !docente.google) return omitido('email_sin_verificar')
      if (/\.invalid$/.test(email)) return omitido('email_invalido')
      // 6 · destinatario permitido fuera de producción real
      if (!destinatarioPermitido(email, { produccionReal, adminEmails: env.ADMIN_EMAILS })) return omitido('destinatario_no_permitido')
      destinatario = email
    }

    // 7 · idempotencia: se reserva ANTES de mandar
    reserva = await reservarEnvio(userId, tipo, clave)
    if (reserva === null) return omitido('ya_enviado')

    const ahora = deps.ahora ?? new Date()
    const token = firmarBaja({ userId, tipo: preferenciaDe(tipo) }, ahora)
    const nombre = docente.name?.trim().split(/\s+/)[0] || null
    const mail = await pedido.armar({ nombre, urlDeBaja: urlDeBaja(token) })

    // 8 · Resend
    const res = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.AUTH_RESEND_KEY}`,
        'Content-Type': 'application/json',
        // Si Resend aceptó el mail y nosotros nos enteramos tarde (timeout, proceso caído), el reintento no duplica.
        'Idempotency-Key': `${userId}:${tipo}:${clave}`,
      },
      body: JSON.stringify({
        from: env.AUTH_EMAIL_FROM,
        to: [destinatario],
        subject: mail.asunto,
        text: mail.texto,
        html: mail.html,
        // AI2: a quién le llega la respuesta (opcional; sin la variable no se manda reply_to).
        ...(env.MAESTRIA_MAILS_RESPONDER_A?.trim() ? { reply_to: env.MAESTRIA_MAILS_RESPONDER_A.trim() } : {}),
        headers: {
          'List-Unsubscribe': `<${urlDeBajaUnClic(token)}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    })
    if (!res.ok) {
      await cerrarEnvio(reserva, { estado: 'error', motivo: `resend_${res.status}` })
      console.error('[mails] Resend respondió', res.status, 'tipo', tipo)
      return { estado: 'error', motivo: 'error_resend' }
    }
    const cuerpo = (await res.json().catch(() => null)) as { id?: unknown } | null
    const resendId = typeof cuerpo?.id === 'string' ? cuerpo.id : undefined
    await cerrarEnvio(reserva, { estado: 'enviado', resendId })
    return { estado: 'enviado', resendId }
  } catch (error) {
    if (reserva !== null) await cerrarEnvio(reserva, { estado: 'error', motivo: 'error_interno' }).catch(() => undefined)
    captureRouteFailure(error, { endpoint: 'lib/email/enviar-server', operation: 'enviarMailAlDocente' })
    console.error('[mails] no se pudo mandar el mail de tipo', tipo)
    return { estado: 'error', motivo: 'error_interno' }
  }
}
