import { afterEach, describe, expect, it, vi } from 'vitest'
import { esFallaDeRed, mensajeDeFalla } from './falla-de-red'

afterEach(() => vi.unstubAllGlobals())

describe('L18-b · falla de red contra error del servidor', () => {
  it('un fetch rechazado con TypeError es falla de red', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const causa = await fetch('/api/x').catch((e: unknown) => e)
    expect(esFallaDeRed(causa)).toBe(true)
    expect(mensajeDeFalla(causa, 'genérico', 'sin red')).toBe('sin red')
  })

  it('una respuesta 500 (o 4xx) no es falla de red', async () => {
    for (const status of [500, 404]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status })))
      const respuesta = await fetch('/api/x')
      expect(respuesta.ok).toBe(false)
      expect(esFallaDeRed()).toBe(false)
      expect(mensajeDeFalla(respuesta, 'genérico', 'sin red')).toBe('genérico')
    }
  })

  it('con el navegador sin conexión siempre es falla de red', () => {
    vi.stubGlobal('navigator', { onLine: false })
    expect(esFallaDeRed()).toBe(true)
    expect(esFallaDeRed(new Error('otra cosa'))).toBe(true)
  })

  it('otro error (cancelación, respuesta ilegible) con conexión no es falla de red', () => {
    expect(esFallaDeRed(new DOMException('x', 'AbortError'))).toBe(false)
    expect(esFallaDeRed(new SyntaxError('Unexpected token <'))).toBe(false)
  })
})
