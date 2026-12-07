/**
 * ¿La falla es del proveedor de IA? Puro y sin dependencias (lo usan lib/modelos-ia.ts
 * y lib/ia-no-disponible.ts; vive aparte para que los tests que simulan
 * `modelos-ia` no lo pierdan).
 */
const CODIGOS_DE_RED = new Set(['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'ECONNREFUSED', 'EAI_AGAIN', 'EPIPE', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'UND_ERR_HEADERS_TIMEOUT'])
const MENSAJES_DE_CUOTA = /prepayment credits|credit balance is too low|credits? (are|is) (depleted|exhausted)|insufficient (credit|funds|quota)|exceeded your (current )?quota|rate.?limit|resource.?exhausted|overloaded/i
const MENSAJES_DE_RED = /fetch failed|network|socket hang up|terminated|ECONNRESET|ETIMEDOUT|timed? ?out/i
/**
 * 403 por facturación o cuenta suspendida (no por clave mala): el proveedor no
 * atiende, pero el otro sí puede. Texto real de Gemini del 4/12/2026: «Your
 * billing account has an outstanding balance. Make a payment at
 * https://aistudio.google.com/billing to restore service».
 */
const MENSAJES_DE_CUENTA_SUSPENDIDA = /billing account|outstanding balance|make a payment|billing (is )?(not )?(enabled|disabled)|requires billing|project-unavailable|has been suspended|consumer .{0,80}suspended|(account|organization) (is |has been )?disabled/i

/**
 * ¿La falla es del proveedor (y entonces otro proveedor puede salvar el pedido)?
 * Duck typing a propósito: no importa `APICallError` de `ai` para no depender de
 * cómo lo mockee cada test.
 */
export function esFalloDelProveedor(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 3) return false
  const e = error as { name?: string; statusCode?: number; status?: number; code?: string; message?: string; isRetryable?: boolean; cause?: unknown; lastError?: unknown }
  if (e.name === 'AbortError') return false
  // Errores nuestros o del esquema: un «timeout» en su texto no los vuelve culpa del proveedor.
  if (e.name && /Validation|Zod|NoObjectGenerated|NoOutputGenerated|JSONParse|InvalidPrompt|InvalidArgument|InvalidResponseData/i.test(e.name)) return false
  const status = e.statusCode ?? e.status
  if (typeof status === 'number') {
    if (status === 429 || status === 402 || status === 404 || status === 408 || (status >= 500 && status <= 599)) return true
    // 401 nunca: una clave mal puesta tiene que verse. Un 403 sólo si es de facturación o suspensión.
    if (status === 403) return MENSAJES_DE_CUENTA_SUSPENDIDA.test(String(e.message ?? ''))
    // Un 400 sólo si el texto es de crédito/cuota.
    if (status === 400) return /credits? (are|is) (depleted|exhausted)|credit balance is too low|prepayment credits|insufficient (credit|funds|quota)/i.test(String(e.message ?? ''))
    return false
  }
  if (e.code && CODIGOS_DE_RED.has(e.code)) return true
  if (e.name === 'TimeoutError') return true
  if (MENSAJES_DE_CUOTA.test(String(e.message ?? ''))) return true
  if (/^(Error|TypeError|FetchError|AI_APICallError|AI_RetryError)$/.test(String(e.name)) && MENSAJES_DE_RED.test(String(e.message ?? ''))) return true
  if (e.name === 'AI_APICallError' && e.isRetryable) return true
  return esFalloDelProveedor(e.cause, depth + 1) || esFalloDelProveedor(e.lastError, depth + 1)
}

const MARCADOR_API_CALL = Symbol.for('vercel.ai.error.AI_APICallError')

/** ¿Hay en la cadena de causas un error del SDK de IA (APICallError o el RetryError que lo envuelve)? */
function traeUnErrorDelSdk(error: unknown, depth = 0): boolean {
  if (!error || typeof error !== 'object' || depth > 3) return false
  const e = error as { name?: string; cause?: unknown; lastError?: unknown }
  if (e.name === 'AI_APICallError' || e.name === 'AI_RetryError' || (error as Record<symbol, unknown>)[MARCADOR_API_CALL] === true) return true
  return traeUnErrorDelSdk(e.cause, depth + 1) || traeUnErrorDelSdk(e.lastError, depth + 1)
}

/** El primer status HTTP de la cadena de causas (el del proveedor), si hay. */
export function statusDelProveedor(error: unknown, depth = 0): number | undefined {
  if (!error || typeof error !== 'object' || depth > 3) return undefined
  const e = error as { statusCode?: unknown; status?: unknown; cause?: unknown; lastError?: unknown }
  if (typeof e.statusCode === 'number') return e.statusCode
  if (typeof e.status === 'number') return e.status
  return statusDelProveedor(e.lastError, depth + 1) ?? statusDelProveedor(e.cause, depth + 1)
}

/**
 * BA3 · La falla de un proveedor de IA que la persona no puede arreglar: un error del SDK de IA con
 * 429, 5xx, cuota o facturación, o red. NO es: un corte de la base (Neon también dice «fetch failed»), un
 * 404 (el modelo mal configurado: eso tiene que verse como el error que es) ni un 408.
 */
export function esFalloDeIaDelSdk(error: unknown): boolean {
  if (!traeUnErrorDelSdk(error)) return false
  const status = statusDelProveedor(error)
  if (status === 404 || status === 408) return false
  return esFalloDelProveedor(error)
}
