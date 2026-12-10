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

describe('pedirJson · sesión vencida (BJ5)', () => {
  it('un 401 sesion_vencida dispara el aviso global y devuelve el error', async () => {
    const oyente = vi.fn()

    vi.stubGlobal('window', { dispatchEvent: oyente })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401 })))
    expect(await pedirJson('/x')).toEqual({ error: 'Tu sesión venció', codigo: 'sesion_vencida' })
    expect(oyente).toHaveBeenCalledTimes(1)
  })
  it('otro 401 (p. ej. «No autenticado») no dispara el aviso', async () => {
    const oyente = vi.fn()
    vi.stubGlobal('window', { dispatchEvent: oyente })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'No autenticado' }), { status: 401 })))
    await pedirJson('/x')
    expect(oyente).not.toHaveBeenCalled()
  })
})

describe('BL3 · el 429 del tope de escrituras llega al cliente con su texto', () => {
  it('muestra el `error` del servidor', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Vas muy rápido: probá de nuevo en un rato.', codigo: 'tope_de_escrituras' }, { status: 429 })))
    const r = await pedirJson('/api/x', { method: 'POST' })
    expect(r).toEqual({ error: 'Vas muy rápido: probá de nuevo en un rato.', codigo: 'tope_de_escrituras' })
    vi.unstubAllGlobals()
  })
})
