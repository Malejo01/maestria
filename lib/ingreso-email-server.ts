import { randomUUID } from 'node:crypto'
import { sql } from '@/lib/db'
import {
  armarMail,
  destinatarioPermitido,
  emailDisponible,
  produccionRealParaMails,
  evaluarCodigo,
  generarCodigo,
  hashDelCodigo,
  identificador,
  hashDeIp,
  MAX_PEDIDOS_POR_HORA,
  MAX_PEDIDOS_POR_IP_POR_HORA,
  secretoDelHmac,
  topeDiario,
  venceElDia,
  resolverIdDeCuenta,
  venceElCodigo,
  venceElPedido,
  type ResultadoDeVerificar,
} from '@/lib/ingreso-email'

function secreto(): string {
  return secretoDelHmac()
}

async function entornoDeLaBase(): Promise<string | null> {
  try {
    const rows = (await sql`SELECT environment FROM deployment_env LIMIT 1`) as { environment: string }[]
    return rows[0]?.environment ?? null
  } catch {
    return null
  }
}

export type ResultadoDelPedido = 'enviado' | 'limite' | 'omitido' | 'error' | 'no_disponible'

/**
 * Pide un código para `email` (ya normalizado). 'omitido' = se guardó el código
 * pero no se mandó el mail porque la dirección no corresponde fuera de
 * producción; para quien llama es igual que 'enviado' (no se revela nada).
 */
/**
 * Anota un pedido en `identifier` y cuenta los vigentes. Se anota ANTES de
 * contar: dos pedidos a la vez no se saltean el tope. Si pasa el tope, el
 * pedido rechazado no suma (nadie puede mantener bloqueada a otra persona
 * insistiendo). Devuelve true si está dentro del tope.
 */
async function anotarDentroDelTope(identifier: string, vence: Date, tope: number, ahora: Date): Promise<boolean> {
  const marca = randomUUID()
  await sql`
    INSERT INTO verification_tokens (identifier, token, expires)
    VALUES (${identifier}, ${marca}, ${vence.toISOString()})
  `
  const [{ n }] = (await sql`
    SELECT COUNT(*)::int AS n FROM verification_tokens
    WHERE identifier = ${identifier} AND expires > ${ahora.toISOString()}
  `) as { n: number }[]
  if (n > tope) {
    await sql`DELETE FROM verification_tokens WHERE identifier = ${identifier} AND token = ${marca}`
    return false
  }
  return true
}

export async function pedirCodigo(email: string, ahora = new Date(), ip = 'desconocida'): Promise<ResultadoDelPedido> {
  if (!emailDisponible()) return 'no_disponible'

  await sql`
    DELETE FROM verification_tokens
    WHERE expires < NOW()
      AND (identifier LIKE 'codigo:%' OR identifier LIKE 'pedido:%' OR identifier LIKE 'intento:%'
        OR identifier LIKE 'ip:%' OR identifier LIKE 'dia:%')
  `

  // Tres topes: por IP (hash, nunca la IP), por email y global del día.
  if (!(await anotarDentroDelTope(identificador('ip', hashDeIp(ip, secreto())), venceElPedido(ahora), MAX_PEDIDOS_POR_IP_POR_HORA, ahora))) return 'limite'
  if (!(await anotarDentroDelTope(identificador('pedido', email), venceElPedido(ahora), MAX_PEDIDOS_POR_HORA, ahora))) return 'limite'
  if (!(await anotarDentroDelTope(identificador('dia', 'global'), venceElDia(ahora), topeDiario(), ahora))) return 'limite'

  const codigo = generarCodigo()
  await sql`DELETE FROM verification_tokens WHERE identifier IN (${identificador('codigo', email)}, ${identificador('intento', email)})`
  await sql`
    INSERT INTO verification_tokens (identifier, token, expires)
    VALUES (${identificador('codigo', email)}, ${hashDelCodigo(email, codigo, secreto())}, ${venceElCodigo(ahora).toISOString()})
  `

  // LS287: la misma regla que los avisos al docente (un preview o una base que no contesta no son producción real).
  const produccionReal = produccionRealParaMails(process.env, await entornoDeLaBase())
  if (!destinatarioPermitido(email, { produccionReal, adminEmails: process.env.ADMIN_EMAILS })) {
    console.warn('[ingreso] mail omitido: fuera de producción sólo se manda a direcciones de prueba o ADMIN_EMAILS')
    return 'omitido'
  }

  const mail = armarMail(codigo)
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.AUTH_RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.AUTH_EMAIL_FROM,
        to: [email],
        subject: mail.asunto,
        text: mail.texto,
        html: mail.html,
      }),
    })
    if (!res.ok) {
      console.error('[ingreso] Resend respondió', res.status)
      return 'error'
    }
  } catch (err) {
    console.error('[ingreso] no se pudo llamar a Resend:', err instanceof Error ? err.message : 'error')
    return 'error'
  }
  return 'enviado'
}

/** Verifica y, si es correcto, consume el código (sirve una sola vez). */
export async function verificarCodigo(email: string, codigo: string, ahora = new Date()): Promise<ResultadoDeVerificar> {
  // El intento se anota ANTES de comparar: las pruebas en paralelo cuentan igual.
  await sql`
    INSERT INTO verification_tokens (identifier, token, expires)
    VALUES (${identificador('intento', email)}, ${randomUUID()}, ${venceElCodigo(ahora).toISOString()})
  `
  const [{ n }] = (await sql`
    SELECT COUNT(*)::int AS n FROM verification_tokens
    WHERE identifier = ${identificador('intento', email)} AND expires > ${ahora.toISOString()}
  `) as { n: number }[]

  const filas = (await sql`
    SELECT token, expires FROM verification_tokens WHERE identifier = ${identificador('codigo', email)} LIMIT 1
  `) as { token: string; expires: string | Date }[]
  const hashRecibido = hashDelCodigo(email, codigo, secreto())

  const resultado = evaluarCodigo({
    guardado: filas[0] ? { token: filas[0].token, expires: new Date(filas[0].expires) } : null,
    hashRecibido,
    intentosVigentes: n,
    ahora,
  })
  if (resultado !== 'ok') return resultado

  // Consumir: si dos pedidos llegan juntos, sólo uno recibe la fila.
  const borradas = (await sql`
    DELETE FROM verification_tokens
    WHERE identifier = ${identificador('codigo', email)} AND token = ${hashRecibido}
    RETURNING token
  `) as unknown[]
  if (borradas.length === 0) return 'sin_codigo'
  await sql`DELETE FROM verification_tokens WHERE identifier = ${identificador('intento', email)}`
  return 'ok'
}

/**
 * Regla de cuenta única. Si ya existe un usuario con ese email (sin importar
 * por qué método entró antes) se usa SU id; si no, el que trae el proveedor.
 * Nunca se borra nada. Con un id ya existente (Google de hoy) devuelve ese mismo id.
 */
export async function resolverIdDeUsuario(email: string, idDelProveedor: string): Promise<string> {
  const rows = (await sql`
    SELECT id FROM users
    WHERE id = ${idDelProveedor} OR lower(email) = lower(${email})
    ORDER BY (id = ${idDelProveedor}) DESC, created_at ASC
    LIMIT 1
  `) as { id: string }[]
  return resolverIdDeCuenta(idDelProveedor, rows[0] ?? null)
}
