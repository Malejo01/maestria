import { describe, expect, it } from 'vitest'
import { esFalloDeIaDelSdk, esFalloDelProveedor, statusDelProveedor } from './fallo-del-proveedor'

describe('esFalloDelProveedor', () => {
  it('429, 402, 404, 408 y 5xx son del proveedor', () => {
    for (const statusCode of [429, 402, 404, 408, 500, 503, 599]) expect(esFalloDelProveedor({ statusCode })).toBe(true)
  })

  it('401 nunca (una clave mal puesta tiene que verse); 400 sin texto de crédito tampoco', () => {
    expect(esFalloDelProveedor({ statusCode: 401, message: 'billing account' })).toBe(false)
    expect(esFalloDelProveedor({ status: 400, message: 'bad request' })).toBe(false)
    expect(esFalloDelProveedor({ status: 400, message: 'Your credit balance is too low' })).toBe(true)
  })

  it('403 solo si es de facturación o suspensión', () => {
    expect(esFalloDelProveedor({ statusCode: 403, message: 'Your billing account has an outstanding balance' })).toBe(true)
    expect(esFalloDelProveedor({ statusCode: 403, message: 'API key not valid' })).toBe(false)
  })

  it('códigos de red, TimeoutError y mensajes de cuota', () => {
    expect(esFalloDelProveedor({ code: 'ECONNRESET' })).toBe(true)
    expect(esFalloDelProveedor({ name: 'TimeoutError' })).toBe(true)
    expect(esFalloDelProveedor({ message: 'You exceeded your current quota' })).toBe(true)
    expect(esFalloDelProveedor({ name: 'TypeError', message: 'fetch failed' })).toBe(true)
  })

  it('un AbortError y los errores de esquema no son del proveedor, aunque digan timeout', () => {
    expect(esFalloDelProveedor({ name: 'AbortError', message: 'timeout' })).toBe(false)
    expect(esFalloDelProveedor({ name: 'ZodError', message: 'timeout' })).toBe(false)
    expect(esFalloDelProveedor({ name: 'AI_NoObjectGeneratedError', message: 'timed out' })).toBe(false)
  })

  it('mira la causa hasta 3 niveles, no más; null y no objetos dan false', () => {
    expect(esFalloDelProveedor({ cause: { cause: { statusCode: 503 } } })).toBe(true)
    expect(esFalloDelProveedor({ lastError: { statusCode: 429 } })).toBe(true)
    expect(esFalloDelProveedor({ cause: { cause: { cause: { cause: { statusCode: 503 } } } } })).toBe(false)
    expect(esFalloDelProveedor(null)).toBe(false)
    expect(esFalloDelProveedor('429')).toBe(false)
  })

  it('AI_APICallError reintentable', () => {
    expect(esFalloDelProveedor({ name: 'AI_APICallError', isRetryable: true })).toBe(true)
    expect(esFalloDelProveedor({ name: 'AI_APICallError', isRetryable: false })).toBe(false)
  })
})

describe('statusDelProveedor', () => {
  it('el primer status de la cadena (lastError antes que cause)', () => {
    expect(statusDelProveedor({ statusCode: 429 })).toBe(429)
    expect(statusDelProveedor({ status: 500 })).toBe(500)
    expect(statusDelProveedor({ cause: { status: 503 }, lastError: { statusCode: 429 } })).toBe(429)
    expect(statusDelProveedor({ message: 'x' })).toBeUndefined()
    expect(statusDelProveedor(null)).toBeUndefined()
  })
})

describe('esFalloDeIaDelSdk', () => {
  it('exige un error del SDK en la cadena: un "fetch failed" suelto (la base) no cuenta', () => {
    expect(esFalloDeIaDelSdk({ name: 'TypeError', message: 'fetch failed' })).toBe(false)
    expect(esFalloDeIaDelSdk({ name: 'AI_APICallError', statusCode: 503 })).toBe(true)
    expect(esFalloDeIaDelSdk({ name: 'AI_RetryError', lastError: { name: 'AI_APICallError', statusCode: 429 } })).toBe(true)
  })

  it('el marcador de símbolo también cuenta como error del SDK', () => {
    const e = Object.assign(new Error('x'), { statusCode: 500 }) as unknown as Record<symbol, unknown>
    e[Symbol.for('vercel.ai.error.AI_APICallError')] = true
    expect(esFalloDeIaDelSdk(e)).toBe(true)
  })

  it('un 404 o un 408 del SDK no son "falla de IA" (modelo mal configurado)', () => {
    expect(esFalloDeIaDelSdk({ name: 'AI_APICallError', statusCode: 404 })).toBe(false)
    expect(esFalloDeIaDelSdk({ name: 'AI_APICallError', statusCode: 408 })).toBe(false)
  })
})
