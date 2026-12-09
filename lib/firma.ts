/**
 * Firma HMAC-SHA256 con AUTH_SECRET (Web Crypto: sirve en rutas y en middleware).
 * La usan la sesión de invitado (lib/guest-session.ts) y las consignas firmadas del
 * trabajo práctico (BI3).
 */
function getSecret(): string {
  // Misma cadena de respaldo que auth.ts: las firmas viven o mueren juntas.
  return process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? 'maestria-fallback-secret-key-2026'
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function firmar(valor: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(getSecret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return toBase64Url(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(valor)))
}

/** Comparación en tiempo constante: no filtra bytes de la firma por salir antes. */
function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

export async function verificar(valor: string, firma: unknown): Promise<boolean> {
  return typeof firma === 'string' && iguales(await firmar(valor), firma)
}
