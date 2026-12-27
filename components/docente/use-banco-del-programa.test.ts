// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import type { PedidoDelBancoEnArmar } from '@/lib/programas-compartidos-banco-armar'
import { ESPERA_DEL_BANCO_MS, useBancoDelPrograma } from './use-banco-del-programa'

const pedido = (cambios: Partial<PedidoDelBancoEnArmar> = {}): PedidoDelBancoEnArmar => ({
  materiaId: 5,
  temas: [{ id: 't1', name: 'Tema 1' }],
  tipos: ['multiple_choice'],
  cantidad: 10,
  previas: [],
  ...cambios,
})

const respuesta = (cuerpo: unknown, status = 200) => ({ ok: status < 400, status, json: async () => cuerpo })
const banco = (...textos: string[]) => respuesta({ disponible: true, preguntas: textos.map((question, i) => ({ id: `q${i + 1}`, question })), cuantas: textos.length })
const fetchMock = vi.fn()

beforeEach(() => {
  vi.useFakeTimers()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const pasar = (ms = ESPERA_DEL_BANCO_MS) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

function montar(inicial: { p: PedidoDelBancoEnArmar | null; abierto: boolean }) {
  return renderHook(({ p, abierto }) => useBancoDelPrograma(p, abierto), { initialProps: inicial })
}

describe('L11-2 · useBancoDelPrograma', () => {
  it('sin pedido no pide nada; con pedido espera 300 ms y hace un POST', async () => {
    fetchMock.mockResolvedValue(banco('Una'))
    const { result, rerender } = montar({ p: null, abierto: false })
    await pasar(1000)
    expect(fetchMock).not.toHaveBeenCalled()
    rerender({ p: pedido(), abierto: true })
    await pasar(ESPERA_DEL_BANCO_MS - 1)
    expect(fetchMock).not.toHaveBeenCalled()
    // Hasta la primera respuesta no se sabe si hay banco: no se muestra nada.
    expect(result.current.estado).toBe('nada')
    await pasar(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/teacher/banco-del-programa')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual(pedido())
    expect(result.current).toMatchObject({ estado: 'listo', cuantas: 1 })
  })

  it('varios cambios seguidos hacen un solo pedido, y un render igual no vuelve a pedir', async () => {
    fetchMock.mockResolvedValue(banco('Una'))
    const { rerender } = montar({ p: pedido(), abierto: true })
    rerender({ p: pedido({ cantidad: 11 }), abierto: true })
    rerender({ p: pedido({ cantidad: 12 }), abierto: true })
    await pasar()
    rerender({ p: pedido({ cantidad: 12 }), abierto: true })
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('al cambiar el pedido queda «cargando» con lo anterior, y la respuesta vieja no pisa a la nueva', async () => {
    fetchMock.mockResolvedValueOnce(banco('Una'))
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    let soltarLaVieja: (r: unknown) => void = () => {}
    fetchMock.mockImplementationOnce(() => new Promise((r) => (soltarLaVieja = r)))
    rerender({ p: pedido({ tipos: ['true_false'] }), abierto: true })
    expect(result.current).toMatchObject({ estado: 'cargando', cuantas: 1 })
    await pasar()
    fetchMock.mockResolvedValueOnce(banco('Tres', 'Cuatro', 'Cinco'))
    rerender({ p: pedido({ cantidad: 20 }), abierto: true })
    await pasar()
    expect((fetchMock.mock.calls[1] as [string, RequestInit])[1].signal?.aborted).toBe(true)
    expect(result.current).toMatchObject({ estado: 'listo', cuantas: 3 })
    await act(async () => { soltarLaVieja(banco('Vieja')) })
    expect(result.current).toMatchObject({ estado: 'listo', cuantas: 3 })
  })

  it('con disponible:false no hay nada, tampoco mientras vuelve a pedir', async () => {
    fetchMock.mockResolvedValue(respuesta({ disponible: false }))
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    expect(result.current.estado).toBe('nada')
    rerender({ p: pedido({ cantidad: 20 }), abierto: true })
    expect(result.current.estado).toBe('nada')
  })

  it.each([
    ['503', () => Promise.resolve(respuesta({ error: 'x' }, 503))],
    ['red caída', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['respuesta rara', () => Promise.resolve(respuesta({}))],
  ])('si la lectura falla (%s) y nunca hubo banco, no hay nada; si ya había, «falla»', async (_nombre, contestar) => {
    fetchMock.mockImplementation(contestar)
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    expect(result.current.estado).toBe('nada')
    fetchMock.mockResolvedValueOnce(banco('Una'))
    rerender({ p: pedido({ cantidad: 11 }), abierto: true })
    await pasar()
    expect(result.current.estado).toBe('listo')
    rerender({ p: pedido({ cantidad: 12 }), abierto: true })
    await pasar()
    expect(result.current.estado).toBe('falla')
    // Y sigue siendo una falla de una materia con banco en la lectura siguiente.
    rerender({ p: pedido({ cantidad: 13 }), abierto: true })
    expect(result.current.estado).toBe('cargando')
    await pasar()
    expect(result.current.estado).toBe('falla')
  })

  it('L13.4 · «reintentar» vuelve a pedir lo mismo: «cargando» y después lo nuevo (o la falla otra vez)', async () => {
    fetchMock.mockResolvedValueOnce(banco('Una'))
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    fetchMock.mockResolvedValue(respuesta({ error: 'x' }, 503))
    rerender({ p: pedido({ cantidad: 11 }), abierto: true })
    await pasar()
    const reintentar = () => act(() => { if (result.current.estado === 'falla') result.current.reintentar() })
    reintentar()
    expect(result.current.estado).toBe('cargando')
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(result.current.estado).toBe('falla')
    fetchMock.mockResolvedValue(banco('Una', 'Dos'))
    reintentar()
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect((fetchMock.mock.calls[3] as [string, RequestInit])[1].body).toBe((fetchMock.mock.calls[1] as [string, RequestInit])[1].body)
    expect(result.current).toMatchObject({ estado: 'listo', cuantas: 2 })
  })

  it('el banco de una materia no vale para el error de otra', async () => {
    fetchMock.mockResolvedValueOnce(banco('Una'))
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    fetchMock.mockResolvedValue(respuesta({ error: 'x' }, 503))
    rerender({ p: pedido({ materiaId: 9 }), abierto: true })
    await pasar()
    expect(result.current.estado).toBe('nada')
  })

  it('al reabrir con el mismo pedido no vale lo leído antes: «cargando» hasta la respuesta nueva', async () => {
    fetchMock.mockResolvedValueOnce(banco('Ya usada'))
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    rerender({ p: pedido(), abierto: false })
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    fetchMock.mockResolvedValueOnce(banco('Nueva', 'Otra'))
    rerender({ p: pedido(), abierto: true })
    expect(result.current.estado).toBe('cargando')
    await pasar(ESPERA_DEL_BANCO_MS - 1)
    expect(result.current.estado).toBe('cargando')
    await pasar(1)
    expect(result.current).toMatchObject({ estado: 'listo', cuantas: 2 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('lee antes de abrir, así al abrir ya se sabe que hay banco', async () => {
    fetchMock.mockResolvedValue(banco('Una'))
    const { result, rerender } = montar({ p: pedido(), abierto: false })
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    rerender({ p: pedido(), abierto: true })
    expect(result.current.estado).toBe('cargando')
  })

  it('si la materia no tiene banco, con el diálogo cerrado no insiste; al abrir vuelve a preguntar', async () => {
    fetchMock.mockResolvedValue(respuesta({ disponible: false }))
    const { rerender } = montar({ p: pedido(), abierto: false })
    await pasar()
    rerender({ p: pedido({ cantidad: 11 }), abierto: false })
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    rerender({ p: pedido({ cantidad: 11 }), abierto: true })
    await pasar()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('sin pedido (cantidad a medio escribir) conserva lo último; de otra materia no muestra nada', async () => {
    fetchMock.mockResolvedValue(banco('Una'))
    const { result, rerender } = montar({ p: pedido(), abierto: true })
    await pasar()
    rerender({ p: null, abierto: true })
    await pasar()
    expect(result.current).toMatchObject({ estado: 'listo', cuantas: 1 })
    rerender({ p: pedido({ materiaId: 9 }), abierto: false })
    expect(result.current.estado).toBe('nada')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
