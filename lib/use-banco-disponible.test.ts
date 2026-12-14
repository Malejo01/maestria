import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bancoDisponible, olvidarBancoDisponible } from './use-banco-disponible'
import { olvidarLecturas } from './pedir-json'

const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status })

beforeEach(() => {
  olvidarBancoDisponible()
  olvidarLecturas()
  vi.unstubAllGlobals()
})

describe('bancoDisponible · LS81', () => {
  it('un fallo no queda guardado: el segundo montaje vuelve a pedir y ve el banco', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ error: 'x' }, 500)).mockResolvedValueOnce(json({ disponible: true }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await bancoDisponible()).toBe(false)
    expect(await bancoDisponible()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('un error de red tampoco queda guardado', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('red')).mockResolvedValueOnce(json({ disponible: true }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await bancoDisponible()).toBe(false)
    expect(await bancoDisponible()).toBe(true)
  })

  it('una respuesta buena se guarda, también el false del servidor: una sola lectura por carga', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ disponible: false }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await bancoDisponible()).toBe(false)
    expect(await bancoDisponible()).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('dos montajes a la vez comparten un solo pedido', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ disponible: true }))
    vi.stubGlobal('fetch', fetchMock)
    const [a, b] = await Promise.all([bancoDisponible(), bancoDisponible()])
    expect([a, b]).toEqual([true, true])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
