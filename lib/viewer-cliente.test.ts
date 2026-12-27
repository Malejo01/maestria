// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const CLAVE = 'maestria:viewer-id'

/** El módulo guarda estado propio (pedido en curso y último id): cada test lo carga de cero. */
async function cargar() {
  vi.resetModules()
  return import('./viewer-cliente')
}

beforeEach(() => window.sessionStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('viewer-cliente', () => {
  it('pide el id una vez, lo recuerda en sessionStorage y lo conoce sin pedir de nuevo', async () => {
    const pedido = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: 'u-1' }) })
    vi.stubGlobal('fetch', pedido)
    const { obtenerViewerId, viewerIdConocido } = await cargar()
    expect(viewerIdConocido()).toBeNull()
    expect(await obtenerViewerId()).toBe('u-1')
    expect(await obtenerViewerId()).toBe('u-1')
    expect(pedido).toHaveBeenCalledTimes(1)
    expect(pedido).toHaveBeenCalledWith('/api/student/viewer', { cache: 'no-store' })
    expect(window.sessionStorage.getItem(CLAVE)).toBe('u-1')
    expect(viewerIdConocido()).toBe('u-1')
  })

  it('EQC6.6: sin id (sin sesión todavía, o la base caída) no se memoriza ni borra lo recordado; el próximo pedido reintenta', async () => {
    window.sessionStorage.setItem(CLAVE, 'u-9')
    const pedido = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: null }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'u-9' }) })
    vi.stubGlobal('fetch', pedido)
    const { obtenerViewerId, viewerIdConocido } = await cargar()
    // Dos pantallas a la vez comparten el pedido, y nadie reintenta solo.
    expect(await Promise.all([obtenerViewerId(), obtenerViewerId()])).toEqual([null, null])
    expect(pedido).toHaveBeenCalledTimes(1)
    expect(viewerIdConocido()).toBe('u-9')
    expect(await obtenerViewerId()).toBe('u-9')
    expect(pedido).toHaveBeenCalledTimes(2)
  })

  it('una respuesta no ok da null', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }))
    const { obtenerViewerId } = await cargar()
    expect(await obtenerViewerId()).toBeNull()
  })

  it('sin conexión devuelve lo recordado de la pestaña y la próxima vez vuelve a pedir', async () => {
    window.sessionStorage.setItem(CLAVE, 'u-9')
    const pedido = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'u-9' }) })
    vi.stubGlobal('fetch', pedido)
    const { obtenerViewerId } = await cargar()
    expect(await obtenerViewerId()).toBe('u-9')
    expect(await obtenerViewerId()).toBe('u-9')
    expect(pedido).toHaveBeenCalledTimes(2)
  })
})

describe('EQC6.6 · cuando la persona sale sin recargar la página', () => {
  const de = (id: string) => ({ ok: true, json: async () => ({ id }) })

  it('olvidarViewer borra lo conocido y lo recordado, y el próximo pedido pregunta de nuevo', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(de('guest_1')).mockResolvedValueOnce(de('guest_2')))
    const { obtenerViewerId, viewerIdConocido, olvidarViewer } = await cargar()
    await obtenerViewerId()
    olvidarViewer()
    expect(viewerIdConocido()).toBeNull()
    expect(window.sessionStorage.getItem(CLAVE)).toBeNull()
    expect(await obtenerViewerId()).toBe('guest_2')
  })

  it('un pedido que venía en camino no vuelve a poner a quien se fue', async () => {
    let responder: (r: unknown) => void = () => {}
    vi.stubGlobal('fetch', vi.fn(() => new Promise((r) => { responder = r })))
    const { obtenerViewerId, viewerIdConocido, olvidarViewer } = await cargar()
    const viejo = obtenerViewerId()
    await Promise.resolve()
    olvidarViewer()
    responder(de('guest_1'))
    expect(await viejo).toBeNull()
    expect(viewerIdConocido()).toBeNull()
  })

  it('«No soy…» del portal y cerrar sesión (los dos borran los borradores) lo olvidan', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(de('guest_1')))
    const { obtenerViewerId, viewerIdConocido } = await cargar()
    const { borrarBorradoresDelNavegador } = await import('./borrador-tp')
    await obtenerViewerId()
    borrarBorradoresDelNavegador()
    expect(viewerIdConocido()).toBeNull()
  })
})
