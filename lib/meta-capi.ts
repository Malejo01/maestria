import { createHash } from 'node:crypto'
import { normalizarUtm } from '@/lib/origen'

/**
 * AW3 · API de conversiones de Meta, del lado del servidor.
 *
 * Apagada por válvula: sin `META_PIXEL_ID` y `META_CAPI_TOKEN` no hace nada.
 * Solo eventos del docente (registro, prueba activada, pago); nunca de alumnos.
 * El email viaja hasheado (SHA-256 del email sin espacios y en minúsculas).
 * Nunca tira: un error de Meta no tiene que romper un registro ni un pago.
 */

export type EventoMeta = 'CompleteRegistration' | 'StartTrial' | 'Purchase'

export type PedidoEventoMeta = {
  evento: EventoMeta
  email: string
  userId: string
  hito: string
  valor?: number
  moneda?: string
}

export type ResultadoEventoMeta = { enviado: true } | { enviado: false; motivo: 'apagado' | 'sin_email' | 'error' }

const VERSION_API = 'v21.0'
const TIMEOUT_MS = 3000

export function hashearEmail(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
}

/** Determinístico: el mismo hito del mismo docente da el mismo id y Meta deduplica. */
export function eventIdDe(hito: string, userId: string): string {
  return `${hito}-${userId}`
}

export interface DatosWeb {
  url?: string
  userAgent?: string
}

/** Las únicas rutas que viajan enteras: las públicas sin ids ni tokens en el camino. */
const RUTAS_SIN_DATOS = /^\/(sign-in|precios|profes(\/a[123])?|teacher)?$/

/** La URL de la página, sin más query que las `utm_*` limpias (una con «@» no pasa) y sin ids en la ruta. */
export function urlSinDatos(valor: string | null | undefined): string | undefined {
  if (!valor) return undefined
  try {
    const url = new URL(valor)
    const utm = new URLSearchParams()
    for (const clave of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content']) {
      const limpio = normalizarUtm(url.searchParams.get(clave))
      if (limpio) utm.set(clave, limpio)
    }
    const query = utm.toString()
    return `${url.origin}${RUTAS_SIN_DATOS.test(url.pathname) ? url.pathname : '/'}${query ? `?${query}` : ''}`
  } catch {
    return undefined
  }
}

/**
 * L62 · APAGADO salvo `MAESTRIA_CAPI_DATOS_WEB=1` (lo decide Mauro: es mandar más datos a Meta). Solo para el alta, que es el
 * único evento que sale del pedido de la persona: un pago llega por el webhook de Mercado Pago.
 */
async function datosDelAlta(p: PedidoEventoMeta, env: Record<string, string | undefined>): Promise<DatosWeb> {
  if (env.MAESTRIA_CAPI_DATOS_WEB?.trim() !== '1' || p.evento !== 'CompleteRegistration') return {}
  try {
    const { headers } = await import('next/headers')
    const cabeceras = await headers()
    return { url: urlSinDatos(cabeceras.get('referer')), userAgent: cabeceras.get('user-agent')?.slice(0, 500) || undefined }
  } catch {
    return {}
  }
}

export function cuerpoDelEvento(p: PedidoEventoMeta, ahora: number = Date.now(), testEventCode?: string, web: DatosWeb = {}) {
  const custom: Record<string, unknown> = {}
  if (typeof p.valor === 'number') {
    custom.value = p.valor
    custom.currency = p.moneda ?? 'ARS'
  }
  const cuerpo: Record<string, unknown> = {
    data: [
      {
        event_name: p.evento,
        event_time: Math.floor(ahora / 1000),
        action_source: 'website',
        event_id: eventIdDe(p.hito, p.userId),
        user_data: { em: [hashearEmail(p.email)], ...(web.userAgent ? { client_user_agent: web.userAgent } : {}) },
        ...(Object.keys(custom).length ? { custom_data: custom } : {}),
        ...(web.url ? { event_source_url: web.url } : {}),
      },
    ],
  }
  if (testEventCode) cuerpo.test_event_code = testEventCode
  return cuerpo
}

export async function enviarEventoMeta(
  p: PedidoEventoMeta,
  env: Record<string, string | undefined> = process.env,
): Promise<ResultadoEventoMeta> {
  const pixel = env.META_PIXEL_ID?.trim()
  const token = env.META_CAPI_TOKEN?.trim()
  if (!pixel || !/^\d{5,20}$/.test(pixel) || !token) return { enviado: false, motivo: 'apagado' }
  if (!p.email?.trim()) return { enviado: false, motivo: 'sin_email' }

  try {
    const respuesta = await fetch(`https://graph.facebook.com/${VERSION_API}/${encodeURIComponent(pixel)}/events`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify(cuerpoDelEvento(p, Date.now(), env.META_TEST_EVENT_CODE?.trim() || undefined, await datosDelAlta(p, env))),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!respuesta.ok) {
      console.warn(`[meta-capi] ${p.evento} respondió ${respuesta.status}`)
      return { enviado: false, motivo: 'error' }
    }
    return { enviado: true }
  } catch (e) {
    console.warn(`[meta-capi] ${p.evento} falló: ${e instanceof Error ? e.name : 'error'}`)
    return { enviado: false, motivo: 'error' }
  }
}
