// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { usePlanDocente, type PlanDelPanel } from './use-plan-docente'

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
