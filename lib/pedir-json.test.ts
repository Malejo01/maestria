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

describe('fetchCompartido · lecturas repetidas (BL4b)', () => {
  it('dos lecturas de la misma URL al mismo tiempo hacen UN pedido y cada una lee su cuerpo', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ a: 1 }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const [uno, dos] = await Promise.all([fetchCompartido('/api/x'), fetchCompartido('/api/x')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(await uno.json()).toEqual({ a: 1 })
    expect(await dos.json()).toEqual({ a: 1 })
  })
  it('una vez resuelta, la próxima lectura vuelve a pedir (no hay datos viejos)', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/y')
    await fetchCompartido('/api/y')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('la «?» sobrante no crea una lectura aparte', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await Promise.all([fetchCompartido('/api/z?'), fetchCompartido('/api/z')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('pedirJson de un GET sin opciones comparte la lectura; con método propio no', async () => {
    vi.stubGlobal('window', {})
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await Promise.all([pedirJson('/api/w'), pedirJson('/api/w')])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await Promise.all([pedirJson('/api/w', { method: 'POST' }), pedirJson('/api/w', { method: 'POST' })])
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })
  it('en el servidor (sin window) no comparte: cada pedido es el suyo', async () => {
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await Promise.all([fetchCompartido('/api/s'), fetchCompartido('/api/s')])
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('una escritura vacía las lecturas en curso: el GET que sale después pide de nuevo', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    let n = 0
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ n: ++n }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const antes = fetchCompartido('/api/v')
    await pedirJson('/api/v', { method: 'POST' })
    const despues = fetchCompartido('/api/v')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    await Promise.all([antes, despues])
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
