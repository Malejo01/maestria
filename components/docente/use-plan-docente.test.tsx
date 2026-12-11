// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { olvidarLecturas } from '@/lib/pedir-json'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { avisarCambioDelPlan, usePlanDocente, type PlanDelPanel } from './use-plan-docente'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const plan = { plan: { estado: 'activo' }, renovar: null } as unknown as PlanDelPanel
const fetchMock = vi.fn()

afterEach(() => {
  cleanup()
  fetchMock.mockReset()
  vi.unstubAllGlobals()
})

describe('AQ1 · usePlanDocente con el plan que trajo el servidor', () => {
  it('arranca cargado y con el plan, sin pedirlo otra vez', async () => {
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePlanDocente('a', plan))
    expect(result.current.cargado).toBe(true)
    expect(result.current.datos).toBe(plan)
    // Se vacían las promesas pendientes: se afirma que NO se pide el plan otra vez; no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('sin plan inicial lo pide al navegador, como siempre', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(plan), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePlanDocente('a'))
    expect(result.current.cargado).toBe(false)
    await waitFor(() => expect(result.current.cargado).toBe(true))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('después de la primera vez, si cambia lo que lo refresca, lo relee', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(plan), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { rerender } = renderHook(({ k }) => usePlanDocente(k, plan), { initialProps: { k: 'a' } })
    rerender({ k: 'b' })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })
})

beforeEach(() => olvidarLecturas())

describe('AT6b · el plan se relee al avisar que cambió un alumno', () => {
  it('sin recargar la página: el aviso vuelve a pedir el plan', async () => {
    let alumnos = 2
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos }, renovar: null })))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePlanDocente())
    await waitFor(() => expect(result.current.datos?.plan).toMatchObject({ alumnos: 2 }))
    alumnos = 3
    act(() => avisarCambioDelPlan())
    await waitFor(() => expect(result.current.datos?.plan).toMatchObject({ alumnos: 3 }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

describe('LS7 · el plan se lee una sola vez entre las partes de la pantalla', () => {
  it('dos usos del plan, uno atrás del otro, hacen UN pedido', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 2 }, renovar: null })))
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockClear()
    const uno = renderHook(() => usePlanDocente())
    await waitFor(() => expect(uno.result.current.cargado).toBe(true))
    const dos = renderHook(() => usePlanDocente())
    await waitFor(() => expect(dos.result.current.cargado).toBe(true))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('«recargar» a mano vuelve al servidor, no al guardado', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 2 }, renovar: null })))
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockClear()
    const { result } = renderHook(() => usePlanDocente())
    await waitFor(() => expect(result.current.cargado).toBe(true))
    act(() => result.current.recargar())
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })
  it('`refrescarCon` que pasa de undefined a su primer valor no vuelve a pedir; un cambio de verdad sí', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 2 }, renovar: null })))
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockClear()
    const { result, rerender } = renderHook(({ clave }: { clave?: string }) => usePlanDocente(clave), { initialProps: { clave: undefined as string | undefined } })
    await waitFor(() => expect(result.current.cargado).toBe(true))
    rerender({ clave: '0-0-0' })
    // Se vacían las promesas pendientes: se afirma que pasar de `undefined` al primer valor NO vuelve a pedir; no hay evento que esperar.
    await act(async () => {
      await vaciarPromesas()
    }) // LS136b: dentro de act, la lectura simulada contesta mientras se espera
    expect(fetchMock).toHaveBeenCalledTimes(1)
    rerender({ clave: '1-0-0' })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
  })
})

