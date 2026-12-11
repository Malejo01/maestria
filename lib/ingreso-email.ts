/**
 * Ingreso con email y código de 6 dígitos: la parte pura (sin base ni red).
 *
 * Auth.js no sirve acá: su proveedor de email exige un adapter y esta app va
 * con JWT sin adapter. El código es propio y entra por un proveedor
 * `Credentials`. La parte con base de datos está en lib/ingreso-email-server.ts.
 */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

export { EMAIL_PROVIDER_ID, LARGO_DEL_CODIGO, esquemaDelPedido, normalizarEmail, normalizarCodigo } from '@/lib/ingreso-email-formato'
import { LARGO_DEL_CODIGO } from '@/lib/ingreso-email-formato'

export const VENCE_EN_MINUTOS = 10
export const MAX_PEDIDOS_POR_HORA = 5
export const MAX_INTENTOS_POR_CODIGO = 5

/** Destinatarios que reciben mail aunque no sea producción real (Resend los acepta sin entregar nada). */
export const DESTINATARIO_DE_PRUEBA = 'delivered@resend.dev'

export function generarCodigo(): string {
  return String(randomInt(0, 10 ** LARGO_DEL_CODIGO)).padStart(LARGO_DEL_CODIGO, '0')
}

/** Lo que se guarda en `verification_tokens.token`: nunca el código. */
export function hashDelCodigo(email: string, codigo: string, secreto: string): string {
  return createHmac('sha256', secreto).update(`${email}\n${codigo}`).digest('hex')
}

/** Comparación en tiempo constante de dos hashes hexadecimales. */
export function hashesIguales(a: string, b: string): boolean {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

// ─── Qué filas de verification_tokens usa cada cosa ──────────────────────────
// La tabla sólo tiene (identifier, token, expires). Se resuelve sin migración
// con tres prefijos en `identifier`:
//   codigo:<email>  token = hash del código vigente      expires = +10 min
//   pedido:<email>  token = aleatorio, una fila por pedido  expires = +1 hora
//   intento:<email> token = aleatorio, una fila por intento expires = +10 min
//   ip:<hash de la IP> y dia:global  una fila por pedido (1 hora y 24 horas)
export type TipoDeFila = 'codigo' | 'pedido' | 'intento' | 'ip' | 'dia'
export const identificador = (tipo: TipoDeFila, email: string) => `${tipo}:${email}`

export function venceElCodigo(ahora: Date): Date {
  return new Date(ahora.getTime() + VENCE_EN_MINUTOS * 60_000)
}
export function venceElPedido(ahora: Date): Date {
  return new Date(ahora.getTime() + 60 * 60_000)
}

/** `pedidosVigentes` incluye el que se está haciendo ahora. */
export function pedidoPermitido(pedidosVigentes: number): boolean {
  return pedidosVigentes <= MAX_PEDIDOS_POR_HORA
}

export type ResultadoDeVerificar = 'ok' | 'vencido' | 'incorrecto' | 'sin_intentos' | 'sin_codigo'

/**
 * Decide sobre un código. `intentosVigentes` incluye el intento actual.
 * `guardado` es la fila `codigo:` (o null si no hay o ya se usó).
 */
export function evaluarCodigo(args: {
  guardado: { token: string; expires: Date } | null
  hashRecibido: string
  intentosVigentes: number
  ahora: Date
}): ResultadoDeVerificar {
  const { guardado, hashRecibido, intentosVigentes, ahora } = args
  if (intentosVigentes > MAX_INTENTOS_POR_CODIGO) return 'sin_intentos'
  if (!guardado) return 'sin_codigo'
  if (guardado.expires.getTime() <= ahora.getTime()) return 'vencido'
  return hashesIguales(guardado.token, hashRecibido) ? 'ok' : 'incorrecto'
}

/** Misma cuenta: si ya hay un usuario con ese email se usa SU id; si no, el del proveedor. */
export function resolverIdDeCuenta(idDelProveedor: string, existente: { id: string } | null): string {
  return existente?.id ?? idDelProveedor
}

// ─── Disponibilidad y destinatarios ──────────────────────────────────────────
type Env = Record<string, string | undefined>

export function emailDisponible(env: Env = process.env): boolean {
  return Boolean(env.AUTH_RESEND_KEY?.trim() && env.AUTH_EMAIL_FROM?.trim())
}

/**
 * Fuera de producción real sólo se manda a la dirección de prueba de Resend o
 * a las de ADMIN_EMAILS: un test en staging nunca le escribe a un docente.
 */
export function destinatarioPermitido(
  email: string,
  opciones: { produccionReal: boolean; adminEmails?: string },
): boolean {
  if (opciones.produccionReal) return true
  const e = email.trim().toLowerCase()
  if (e === DESTINATARIO_DE_PRUEBA) return true
  return (opciones.adminEmails ?? '')
    .split(',')
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean)
    .includes(e)
}

/**
 * «Producción real» para los mails (LS287: la regla es una sola, para el código de ingreso y para los avisos): NODE_ENV
 * production, un deploy de producción (un preview de Vercel con la base de producción NO lo es: VERCEL_ENV debe faltar
 * o ser 'production') y una base que se declara de verdad, no staging. Si la base no contesta (null) NO se asume
 * producción: lo conservador es mandar a menos gente.
 */
export function produccionRealParaMails(env: Env, entornoDeLaBase: string | null): boolean {
  if (entornoDeLaBase === null) return false
  if (env.VERCEL_ENV && env.VERCEL_ENV !== 'production') return false
  return esProduccionReal(env.NODE_ENV, entornoDeLaBase)
}

/** Producción real = NODE_ENV production y una base que no se declara staging. */
export function esProduccionReal(nodeEnv: string | undefined, entornoDeLaBase: string | null): boolean {
  return nodeEnv === 'production' && entornoDeLaBase !== 'staging'
}

export function armarMail(codigo: string): { asunto: string; texto: string; html: string } {
  const asunto = 'Tu código para entrar a MaestrIA'
  const texto = `Tu código para entrar a MaestrIA: ${codigo}. Vence en ${VENCE_EN_MINUTOS} minutos. Si no lo pediste, ignorá este mail.`
  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif">
<p style="font-size:18px;font-weight:600;margin:0 0 16px">MaestrIA</p>
<p style="margin:0 0 8px">Tu código para entrar a MaestrIA:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:0 0 16px">${codigo}</p>
<p style="margin:0 0 8px">Vence en ${VENCE_EN_MINUTOS} minutos.</p>
<p style="margin:0;opacity:.7">Si no lo pediste, ignorá este mail.</p>
</body></html>`
  return { asunto, texto, html }
}

// ─── Topes por IP y por día, y reglas de seguridad ───────────────────────────
export const MAX_PEDIDOS_POR_IP_POR_HORA = 20
export const MAX_MAILS_POR_DIA_DEFAULT = 300

export function topeDiario(env: Env = process.env): number {
  const n = Number(env.MAESTRIA_MAILS_CODIGO_DIA)
  return Number.isInteger(n) && n > 0 ? n : MAX_MAILS_POR_DIA_DEFAULT
}

export function venceElDia(ahora: Date): Date {
  return new Date(ahora.getTime() + 24 * 60 * 60_000)
}

/** La IP nunca se guarda en claro: sólo este hash (con el mismo secreto que los códigos). */
export function hashDeIp(ip: string, secreto: string): string {
  return createHmac('sha256', secreto).update(`ip\n${ip}`).digest('hex').slice(0, 32)
}

/**
 * La IP del cliente, o 'desconocida'. LS287: primero `x-real-ip`, que la plataforma (Vercel) escribe ella misma; sólo si
 * falta, la primera de `x-forwarded-for`. Esa lista puede traer lo que el cliente le agregue en un proxy que no la
 * reescriba, y quien la inventa en cada pedido esquivaría el tope por IP.
 */
export function ipDelPedido(forwardedFor: string | null | undefined, realIp?: string | null): string {
  return realIp?.trim() || forwardedFor?.split(',')[0]?.trim() || 'desconocida'
}

/**
 * Con la cuenta única por email, un Google con email SIN verificar podría
 * fusionarse con la cuenta de otra persona: sólo entra el verificado.
 */
export function googleConEmailVerificado(provider: string, profile: { email_verified?: unknown } | null | undefined): boolean {
  return provider !== 'google' || profile?.email_verified === true
}

/** El secreto del HMAC: en producción nunca la clave de respaldo fija. */
export function secretoDelHmac(env: Env = process.env): string {
  const s = env.AUTH_SECRET ?? env.NEXTAUTH_SECRET
  if (s) return s
  if (env.NODE_ENV === 'production') throw new Error('Falta AUTH_SECRET: no se puede usar el ingreso por código')
  return 'maestria-fallback-secret-key-2026'
}
