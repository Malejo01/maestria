import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { ERRORES, ERRORES_API } from '@/lib/textos'
import { pedirJson, esperarLectura, sembrarLectura, olvidarLecturas } from './pedir-json'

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

describe('pedirJson · el mensaje crudo del servidor no llega a la pantalla (LS276a)', () => {
  it('con `details`, el error es el `error` (el texto para la persona), no el mensaje de la excepción', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'No se pudo guardar', details: 'relation "x" does not exist' }), { status: 500 })))
    expect(await pedirJson('/x')).toEqual({ error: 'No se pudo guardar' })
  })
  it('con solo `details` (sin `error`), cae al texto genérico y no muestra el crudo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ details: 'connection refused' }), { status: 500 })))
    expect(await pedirJson('/x')).toEqual({ error: ERRORES.generico })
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
    // Llamadas al fetch: (1) el GET de antes, (2) la escritura, (3) el GET de después y, si el de antes volvió invalidado
    // antes de que saliera el de después, (+1) su reintento (LS64). El de después se une al reintento si éste sigue en vuelo.
    expect([3, 4]).toContain(fetchMock.mock.calls.length)
    const [a, d] = await Promise.all([antes, despues])
    expect(((await a.json()) as { n: number }).n).toBeGreaterThan(1) // no se quedó con la respuesta de antes de la escritura
    expect(((await d.json()) as { n: number }).n).toBeGreaterThan(1)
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

describe('fetchCompartido · plan y ejemplo se guardan unos segundos (LS7)', () => {
  const respuesta = () => new Response(JSON.stringify({ plan: 1 }), { status: 200 })

  it('dos lecturas del plan una atrás de otra hacen UN pedido', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => respuesta())
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/teacher/plan')
    await fetchCompartido('/api/teacher/plan')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('pasada la vigencia vuelve a pedir', async () => {
    vi.stubGlobal('window', {})
    vi.useFakeTimers()
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => respuesta())
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/teacher/plan')
    vi.setSystemTime(Date.now() + 16_000)
    await fetchCompartido('/api/teacher/plan')
    vi.useRealTimers()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('una escritura de pedirJson y olvidarLectura vacían lo guardado', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido, olvidarLectura } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => respuesta())
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/teacher/plan')
    await pedirJson('/api/teacher/ejemplo', { method: 'POST' })
    await fetchCompartido('/api/teacher/plan')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    olvidarLectura('/api/teacher/plan')
    await fetchCompartido('/api/teacher/plan')
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
  it('un error no se guarda: la próxima lectura reintenta', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 500 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/teacher/plan')
    await new Promise((r) => setTimeout(r, 0))
    await fetchCompartido('/api/teacher/plan')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
  it('otras URLs no se guardan (nada de datos viejos en lo demás)', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido } = await import('./pedir-json')
    const fetchMock = vi.fn().mockImplementation(async () => respuesta())
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/teacher/quizzes')
    await fetchCompartido('/api/teacher/quizzes')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('sembrarLectura (LS7)', () => {
  it('lo que ya trajo la página lo lee el resto sin pedirlo, y vale sólo para las URLs que se guardan', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido, sembrarLectura, olvidarLecturas } = await import('./pedir-json')
    olvidarLecturas()
    const fetchMock = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    sembrarLectura('/api/teacher/plan', { plan: { alumnos: 4 } })
    sembrarLectura('/api/teacher/quizzes', { quizzes: [] })
    expect(await (await fetchCompartido('/api/teacher/plan')).json()).toEqual({ plan: { alumnos: 4 } })
    await fetchCompartido('/api/teacher/quizzes')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('sembrarLectura · EQB12.2 · vale más que una lectura común', () => {
  it('a los 30 s lo del servidor sigue valiendo (una común ya venció) y a los 2 min, no', async () => {
    vi.stubGlobal('window', {})
    vi.useFakeTimers()
    try {
      const { fetchCompartido, sembrarLectura, olvidarLecturas } = await import('./pedir-json')
      olvidarLecturas()
      const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ plan: 'pedido' }), { status: 200 }))
      vi.stubGlobal('fetch', fetchMock)
      sembrarLectura('/api/teacher/plan', { plan: 'servidor' })
      vi.advanceTimersByTime(30_000)
      expect(await (await fetchCompartido('/api/teacher/plan')).json()).toEqual({ plan: 'servidor' })
      expect(fetchMock).not.toHaveBeenCalled()
      vi.advanceTimersByTime(120_000)
      await fetchCompartido('/api/teacher/plan')
      expect(fetchMock).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('LS7 · ajustes del revisor', () => {
  it('un GET del plan que sale durante una escritura y vuelve con datos viejos no queda guardado', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido, olvidarLecturas } = await import('./pedir-json')
    olvidarLecturas()
    let soltarPost!: () => void
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return new Promise<Response>((r) => { soltarPost = () => r(new Response('{}', { status: 200 })) })
      return Promise.resolve(new Response(JSON.stringify({ plan: 'viejo' }), { status: 200 }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const escritura = pedirJson('/api/teacher/ejemplo', { method: 'POST' })
    await fetchCompartido('/api/teacher/plan') // sale durante el POST y queda guardado
    soltarPost()
    await escritura
    await fetchCompartido('/api/teacher/plan')
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(2)
  })
  it('también si la escritura falla', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido, olvidarLecturas } = await import('./pedir-json')
    olvidarLecturas()
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'POST' ? Promise.reject(new Error('sin red')) : Promise.resolve(new Response('{}', { status: 200 })),
    )
    vi.stubGlobal('fetch', fetchMock)
    const escritura = pedirJson('/api/teacher/ejemplo', { method: 'POST' })
    await fetchCompartido('/api/teacher/plan')
    expect(await escritura).toEqual({ error: 'sin red' })
    await fetchCompartido('/api/teacher/plan')
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(2)
  })
  it('sembrarLectura pisa lo que hubiera guardado (el del servidor es más nuevo)', async () => {
    vi.stubGlobal('window', {})
    const { fetchCompartido, sembrarLectura, olvidarLecturas } = await import('./pedir-json')
    olvidarLecturas()
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ plan: 'viejo' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchCompartido('/api/teacher/plan')
    sembrarLectura('/api/teacher/plan', { plan: 'nuevo' })
    expect(await (await fetchCompartido('/api/teacher/plan')).json()).toEqual({ plan: 'nuevo' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('fetchCompartido · el envoltorio de la sesión vencida (LS44)', () => {
  it('una lectura con el fetch de siempre y otra, al instante, con el fetch ya envuelto hacen UN pedido', async () => {
    const ventana: Record<string, unknown> = { location: { origin: 'http://x', href: 'http://x/' } }
    vi.stubGlobal('window', ventana)
    const { fetchCompartido } = await import('./pedir-json')
    const { instalarAvisoDeSesionVencida } = await import('./sesion-vencida')
    const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ a: 1 }), { status: 200 }))
    ventana.fetch = fetchMock
    vi.stubGlobal('fetch', fetchMock)

    const antes = fetchCompartido('/api/ls44-envoltorio')
    // El primer commit instala el envoltorio en `window.fetch`; en el navegador `fetch` global es ese mismo.
    instalarAvisoDeSesionVencida()
    expect(ventana.fetch).not.toBe(fetchMock)
    vi.stubGlobal('fetch', ventana.fetch)
    const despues = fetchCompartido('/api/ls44-envoltorio')

    expect(await (await antes).json()).toEqual({ a: 1 })
    expect(await (await despues).json()).toEqual({ a: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('pedirJson · LS267b · 404', () => {
  it('un 404 trae `noEncontrado: true` junto con el mensaje', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: ERRORES_API.tareaNoEncontrada }), { status: 404 })))
    expect(await pedirJson('/x-404')).toEqual({ error: ERRORES_API.tareaNoEncontrada, noEncontrado: true })
  })
  it('los demás errores no lo traen', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Se cayó' }), { status: 500 })))
    expect(await pedirJson('/x-500')).toEqual({ error: 'Se cayó' })
  })
})

describe('EQB16.3 · esperarLectura', () => {
  beforeEach(() => olvidarLecturas())
  afterEach(() => {
    olvidarLecturas()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('resuelve cuando otra parte siembra la URL', async () => {
    vi.stubGlobal('window', {})
    vi.stubGlobal('fetch', vi.fn())
    const listo = vi.fn()
    void esperarLectura('/api/teacher/plan', 60_000).then(listo)
    await Promise.resolve()
    expect(listo).not.toHaveBeenCalled()
    sembrarLectura('/api/teacher/plan', { plan: 1 })
    await Promise.resolve()
    await Promise.resolve()
    expect(listo).toHaveBeenCalledTimes(1)
  })

  it('si nadie la trae, resuelve al pasar el tope', async () => {
    vi.useFakeTimers()
    const listo = vi.fn()
    void esperarLectura('/api/teacher/plan', 1_000).then(listo)
    await vi.advanceTimersByTimeAsync(999)
    expect(listo).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(listo).toHaveBeenCalledTimes(1)
  })
})
