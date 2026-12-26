// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { olvidarLecturas } from '@/lib/pedir-json'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import { useEstaSemana } from './use-esta-semana'
import type { EstaSemana } from '@/lib/esta-semana-server'

const inicial = { resumen: { total: 2 } } as unknown as EstaSemana
const otra = { resumen: { total: 3 } } as unknown as EstaSemana
const fetchMock = vi.fn()

afterEach(() => {
  cleanup()
  olvidarLecturas()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('EQB7.1 · useEstaSemana con la lectura que trajo el servidor', () => {
  it('arranca con los datos y no pide nada al montar', async () => {
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useEstaSemana(0, true, inicial))
    expect(result.current.datos).toBe(inicial)
    await act(async () => {
      await vaciarPromesas()
    })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sin lectura inicial la pide, como siempre', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(otra), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => useEstaSemana(0, true))
    await waitFor(() => expect(result.current.datos).toEqual(otra))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/teacher/esta-semana')
  })

  it('si cambia lo que la refresca, la vuelve a pedir', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(otra), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { result, rerender } = renderHook(({ v }) => useEstaSemana(v, true, inicial), { initialProps: { v: 0 } })
    rerender({ v: 1 })
    await waitFor(() => expect(result.current.datos).toEqual(otra))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('al salir de «Hoy» y volver, la relee (la de antes puede estar vieja)', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(otra), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { result, rerender } = renderHook(({ activo }) => useEstaSemana(0, activo, inicial), { initialProps: { activo: true } })
    rerender({ activo: false })
    rerender({ activo: true })
    await waitFor(() => expect(result.current.datos).toEqual(otra))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
