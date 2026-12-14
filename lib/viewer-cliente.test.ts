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

  it('una respuesta sin id válido da null y borra lo recordado', async () => {
    window.sessionStorage.setItem(CLAVE, 'viejo')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: '' }) }))
    const { obtenerViewerId } = await cargar()
    expect(await obtenerViewerId()).toBeNull()
    expect(window.sessionStorage.getItem(CLAVE)).toBeNull()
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
