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


describe('EQB12.2 · un solo GET del plan por carga (el que ya hizo el servidor)', () => {
  const ESTADO = [{ plan: { alumnos: 2 }, renovar: null }]
  afterEach(() => vi.useRealTimers())

  it('el panel con el plan del servidor, «Mis tareas», el avatar y el paso de `refrescarCon` a su primer valor: CERO GET aunque la carga sea lenta', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(ESTADO[0]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCompartido } = await import('@/lib/pedir-json')
    // El panel (con `planInicial`) arranca y el plan se siembra para el resto.
    const panel = renderHook(({ k }: { k?: string }) => usePlanDocente(k, ESTADO[0] as unknown as PlanDelPanel), { initialProps: { k: undefined as string | undefined } })
    // Pasan 30 s (mucho más que los 15 s de una lectura común) antes de que lleguen «Mis tareas» y el avatar.
    await act(async () => {
      vi.advanceTimersByTime(30_000)
    })
    const misTareas = renderHook(() => usePlanDocente())
    await act(async () => {
      await fetchCompartido('/api/teacher/plan')
    })
    // Y las tareas terminan de leerse: `refrescarCon` pasa de undefined a su primer valor.
    panel.rerender({ k: '0-0-0' })
    await act(async () => {
      await vaciarPromesas()
    })
    expect(misTareas.result.current.cargado).toBe(true)
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(0)
  })

  it('sin plan del servidor, el plan se pide UNA vez aunque lo usen el panel, «Mis tareas» y el avatar', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(ESTADO[0]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { fetchCompartido } = await import('@/lib/pedir-json')
    const panel = renderHook(() => usePlanDocente('a'))
    const misTareas = renderHook(() => usePlanDocente())
    await act(async () => {
      await fetchCompartido('/api/teacher/plan')
    })
    await waitFor(() => expect(panel.result.current.cargado && misTareas.result.current.cargado).toBe(true))
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(1)
  })

  it('una relectura a mano después de lo del servidor sí vuelve a pedirlo', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(ESTADO[0]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePlanDocente('a', ESTADO[0] as unknown as PlanDelPanel))
    act(() => result.current.recargar())
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
  })
})

describe('EQB12.2b · la siembra no tapa una escritura ni un cambio externo', () => {
  it('una escritura entre el servidor y el primer valor de `refrescarCon` vacía lo sembrado: hay 1 GET', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 3 }, renovar: null }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { pedirJson } = await import('@/lib/pedir-json')
    const panel = renderHook(({ k }: { k?: string }) => usePlanDocente(k, plan), { initialProps: { k: undefined as string | undefined } })
    await act(async () => {
      await pedirJson('/api/teacher/quizzes', { method: 'POST' }) // una tarea generada: vacía las lecturas
    })
    fetchMock.mockClear()
    panel.rerender({ k: '0-0-0' })
    await waitFor(() => expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(1))
  })

  it('una escritura propia (fetch POST a /api/…) con el aviso instalado vacía lo sembrado', async () => {
    const ventana = window as unknown as Record<string, unknown>
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 3 }, renovar: null }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    ventana.fetch = fetchMock
    const { instalarAvisoDeSesionVencida } = await import('@/lib/sesion-vencida')
    const { fetchCompartido } = await import('@/lib/pedir-json')
    instalarAvisoDeSesionVencida()
    vi.stubGlobal('fetch', ventana.fetch)
    renderHook(() => usePlanDocente('a', plan))
    await act(async () => {
      await (ventana.fetch as typeof fetch)('/api/teacher/alumnos', { method: 'POST' })
      await fetchCompartido('/api/teacher/plan')
    })
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(1)
  })

  function visibilidad(estado: 'visible' | 'hidden') {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => estado })
    document.dispatchEvent(new Event('visibilitychange'))
  }
  afterEach(() => {
    Reflect.deleteProperty(document, 'visibilityState')
  })

  it('al volver la pestaña a visible relee el plan (1 GET); al ocultarse y al montar, 0', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 4 }, renovar: null }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePlanDocente('a', plan))
    await act(async () => {
      await vaciarPromesas()
    })
    expect(fetchMock).not.toHaveBeenCalled()
    act(() => visibilidad('hidden'))
    await act(async () => {
      await vaciarPromesas()
    })
    expect(fetchMock).not.toHaveBeenCalled()
    act(() => visibilidad('visible'))
    await waitFor(() => expect(result.current.datos?.plan).toMatchObject({ alumnos: 4 }))
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(1)
  })

  it('EQB13.3 · con dos pantallas que usan el plan, volver a la pestaña hace UN solo GET (lo comparten)', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: { alumnos: 7 }, renovar: null }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const a = renderHook(() => usePlanDocente('a', plan))
    const b = renderHook(() => usePlanDocente('a', plan))
    await act(async () => {
      await vaciarPromesas()
    })
    act(() => visibilidad('visible'))
    await waitFor(() => expect(a.result.current.datos?.plan).toMatchObject({ alumnos: 7 }))
    await waitFor(() => expect(b.result.current.datos?.plan).toMatchObject({ alumnos: 7 }))
    expect(fetchMock.mock.calls.filter(([u]) => u === '/api/teacher/plan')).toHaveLength(1)
  })

  it('al desmontar no queda el listener', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ plan: {}, renovar: null }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const quitar = vi.spyOn(document, 'removeEventListener')
    const { unmount } = renderHook(() => usePlanDocente('a', plan))
    unmount()
    expect(quitar.mock.calls.some(([t]) => t === 'visibilitychange')).toBe(true)
    act(() => visibilidad('visible'))
    await act(async () => {
      await vaciarPromesas()
    })
    expect(fetchMock).not.toHaveBeenCalled()
    quitar.mockRestore()
  })
})
