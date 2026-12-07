// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { avisarCambioDelPlan, usePlanDocente, type PlanDelPanel } from './use-plan-docente'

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
    await new Promise((r) => setTimeout(r, 20))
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
