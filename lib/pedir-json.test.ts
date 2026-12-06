import { afterEach, describe, expect, it, vi } from 'vitest'
import { pedirJson } from './pedir-json'

afterEach(() => vi.unstubAllGlobals())

describe('pedirJson · código estable (AQ4)', () => {
  it('propaga el `codigo` del servidor junto con el mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Mensaje', codigo: 'cierre_antes_de_apertura' }), { status: 400 })))
    expect(await pedirJson('/x')).toEqual({ error: 'Mensaje', codigo: 'cierre_antes_de_apertura' })
  })
  it('sin código, el error queda como siempre', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Mensaje' }), { status: 400 })))
    expect(await pedirJson('/x')).toEqual({ error: 'Mensaje' })
  })
})
