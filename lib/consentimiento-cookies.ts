/**
 * AW3 · Consentimiento de cookies del píxel de Meta.
 *
 * Una sola cookie, `maestria_cookies`, con `si` o `no`, que dura 180 días.
 * Sin cookie no se sabe: el píxel no carga y el aviso se muestra.
 * Las funciones de arriba son puras (reciben el texto de `document.cookie`);
 * las de abajo tocan el navegador y se protegen si no hay `document`.
 */

import { COOKIE_DE_CONSENTIMIENTO } from '@/lib/hitos'

/** Una sola constante: la define `lib/hitos.ts` (la lee el servidor al registrarse). */
export const COOKIE_CONSENTIMIENTO = COOKIE_DE_CONSENTIMIENTO
export const DIAS_DE_CONSENTIMIENTO = 180
/** Evento de `window` con el que el aviso le avisa al píxel que la elección cambió. */
export const EVENTO_CONSENTIMIENTO = 'maestria:cookies'

export type Consentimiento = 'si' | 'no'

/** Lee la elección de un texto tipo `document.cookie`. Cualquier otra cosa es «sin elegir». */
export function leerConsentimiento(cookies: string | null | undefined): Consentimiento | null {
  if (!cookies) return null
  for (const parte of cookies.split(';')) {
    const [nombre, ...resto] = parte.trim().split('=')
    if (nombre !== COOKIE_CONSENTIMIENTO) continue
    const valor = resto.join('=').trim()
    return valor === 'si' || valor === 'no' ? valor : null
  }
  return null
}

/** El texto para asignar a `document.cookie`. */
/** `seguro`: con https lleva Secure (en http el navegador la descartaría). */
export function cookieDeConsentimiento(valor: Consentimiento, seguro = false): string {
  const segundos = DIAS_DE_CONSENTIMIENTO * 24 * 60 * 60
  return `${COOKIE_CONSENTIMIENTO}=${valor}; Max-Age=${segundos}; Path=/; SameSite=Lax${seguro ? '; Secure' : ''}`
}

const esHttps = () => typeof location !== 'undefined' && location.protocol === 'https:'

export function leerConsentimientoDelNavegador(): Consentimiento | null {
  if (typeof document === 'undefined') return null
  return leerConsentimiento(document.cookie)
}

export function guardarConsentimientoEnNavegador(valor: Consentimiento): void {
  if (typeof document === 'undefined') return
  document.cookie = cookieDeConsentimiento(valor, esHttps())
  window.dispatchEvent(new CustomEvent(EVENTO_CONSENTIMIENTO, { detail: valor }))
}

/** El texto para borrar la cookie (vence ya): el aviso vuelve a aparecer. */
export function cookieParaBorrar(seguro = false): string {
  return `${COOKIE_CONSENTIMIENTO}=; Max-Age=0; Path=/; SameSite=Lax${seguro ? '; Secure' : ''}`
}

export function borrarConsentimientoDelNavegador(): void {
  if (typeof document === 'undefined') return
  document.cookie = cookieParaBorrar(esHttps())
}

/** Avisa al servidor la elección (solo la guarda si hay sesión real; sin sesión da 401 y no pasa nada). Nunca tira. */
export async function avisarConsentimientoAlServidor(valor: boolean): Promise<void> {
  try {
    await fetch('/api/user/consentimiento-meta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ valor }),
      keepalive: true,
    })
  } catch {
    // la elección ya quedó en la cookie
  }
}
