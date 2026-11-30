/**
 * Tanda AI · AI1: el link de baja firmado (sin login).
 *
 * Token = base64url(`userId|tipo|vence`) + '.' + HMAC-SHA256 base64url, con el
 * secreto de la app (secretoDelHmac, el mismo del ingreso por código). Vive 90
 * días. `tipo` es una de las tres preferencias o 'todo'. Puro salvo el secreto.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'
import { secretoDelHmac } from '@/lib/ingreso-email'
import { urlDelSitio } from '@/lib/sitio'
import { PREFERENCIAS, type Preferencia } from '@/lib/email/tipos'

export const DIAS_DE_VIDA_DEL_TOKEN = 90
export type TipoDeBaja = Preferencia | 'todo'

export function esTipoDeBaja(valor: unknown): valor is TipoDeBaja {
  return valor === 'todo' || (typeof valor === 'string' && (PREFERENCIAS as readonly string[]).includes(valor))
}

/** Separación de dominio: el mismo secreto firma otras cosas (códigos de ingreso), y una firma no sirve en otro lado. */
const DOMINIO = 'baja-mail:'

function firmar(carga: string, secreto: string): string {
  return createHmac('sha256', secreto).update(DOMINIO + carga).digest('base64url')
}

export function firmarBaja(
  datos: { userId: string; tipo: TipoDeBaja },
  ahora: Date = new Date(),
  secreto: string = secretoDelHmac(),
): string {
  const vence = Math.floor(ahora.getTime() / 1000) + DIAS_DE_VIDA_DEL_TOKEN * 86_400
  const carga = Buffer.from(`${datos.userId}|${datos.tipo}|${vence}`, 'utf8').toString('base64url')
  return `${carga}.${firmar(carga, secreto)}`
}

export type ResultadoDelToken =
  | { ok: true; userId: string; tipo: TipoDeBaja }
  | { ok: false; motivo: 'mal_formado' | 'firma' | 'vencido' }

export function leerBaja(
  token: string | null | undefined,
  ahora: Date = new Date(),
  secreto: string = secretoDelHmac(),
): ResultadoDelToken {
  if (typeof token !== 'string' || token.length > 600) return { ok: false, motivo: 'mal_formado' }
  const partes = token.split('.')
  if (partes.length !== 2 || !partes[0] || !partes[1]) return { ok: false, motivo: 'mal_formado' }
  const [carga, firma] = partes

  const esperada = Buffer.from(firmar(carga, secreto))
  const recibida = Buffer.from(firma)
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) return { ok: false, motivo: 'firma' }

  const texto = Buffer.from(carga, 'base64url').toString('utf8')
  const ultimo = texto.lastIndexOf('|')
  const anteultimo = texto.lastIndexOf('|', ultimo - 1)
  if (ultimo < 0 || anteultimo < 1) return { ok: false, motivo: 'mal_formado' }
  const userId = texto.slice(0, anteultimo)
  const tipo = texto.slice(anteultimo + 1, ultimo)
  const vence = Number(texto.slice(ultimo + 1))
  if (!userId || !esTipoDeBaja(tipo) || !Number.isInteger(vence)) return { ok: false, motivo: 'mal_formado' }
  if (vence * 1000 <= ahora.getTime()) return { ok: false, motivo: 'vencido' }
  return { ok: true, userId, tipo }
}

/** El link de la página de baja (GET). El mismo token sirve para el POST one-click. */
export function urlDeBaja(token: string): string {
  return `${urlDelSitio()}/avisos-mail/baja?t=${encodeURIComponent(token)}`
}

/** El endpoint del one-click (List-Unsubscribe-Post). */
export function urlDeBajaUnClic(token: string): string {
  return `${urlDelSitio()}/api/avisos-mail/baja?t=${encodeURIComponent(token)}`
}
