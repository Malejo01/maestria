// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { usePanelDocente } from './use-panel-docente'
import { useAppStore } from '@/lib/store'
import { olvidarLecturas } from '@/lib/pedir-json'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('seccion=tareas'),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
}))

afterEach(() => {
  cleanup()
  olvidarLecturas()
  vi.unstubAllGlobals()
})

describe('LS44 · las tareas y el historial se piden una vez, aunque lleguen las materias después', () => {
  it('con las materias llegando DESPUÉS de que las tareas ya volvieron, no se repite el pedido (misma URL)', async () => {
    const pedidos: string[] = []
    // Las materias se responden cuando el test lo decide (no por tiempo): primero vuelven las tareas, después las materias.
    let responderMaterias: () => void = () => {}
    const materiasPendientes = new Promise<void>((resolver) => {
      responderMaterias = resolver
    })
    const fetchFalso = vi.fn(async (url: string) => {
      pedidos.push(String(url))
      if (url.startsWith('/api/teacher/programs')) {
        await materiasPendientes
        return new Response(JSON.stringify({ programs: [{ id: 5, name: 'Matemática', level: 'Secundario', degree: '3.º', created_at: new Date().toISOString() }] }))
      }
      return new Response(JSON.stringify({ quizzes: [], attempts: [] }))
    })
    vi.stubGlobal('fetch', fetchFalso)
    const { result } = renderHook(() => usePanelDocente())
    // Las tareas y el historial ya se pidieron, y el panel ya los leyó, mientras las materias siguen sin llegar.
    await waitFor(() => {
      expect(pedidos.filter((u) => u.startsWith('/api/teacher/quizzes'))).toHaveLength(1)
      expect(pedidos.filter((u) => u.startsWith('/api/quiz/history'))).toHaveLength(1)
      expect(result.current.tareasLeidas).toBe(true)
    })
    expect(useAppStore.getState().teacherPrograms).toHaveLength(0)

    act(() => responderMaterias())
    await waitFor(() => expect(useAppStore.getState().teacherPrograms).toHaveLength(1))
    // Con las materias ya en el estado y el panel vuelto a dibujar, los efectos ya corrieron: se vacían los pendientes.
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(pedidos.filter((u) => u.startsWith('/api/teacher/quizzes'))).toHaveLength(1)
    expect(pedidos.filter((u) => u.startsWith('/api/quiz/history'))).toHaveLength(1)
  })
})

describe('EQB7.1 · el historial del alumno no se pide fuera de Mis tareas', () => {
  it('en «Hoy» pide las tareas pero no /api/quiz/history', async () => {
    vi.resetModules()
    vi.doMock('next/navigation', () => ({
      useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
      useSearchParams: () => new URLSearchParams(''),
    }))
    const { usePanelDocente: usar } = await import('./use-panel-docente')
    const pedidos: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      pedidos.push(String(url))
      return new Response(JSON.stringify({ quizzes: [], attempts: [], programs: [] }))
    }))
    const { result } = renderHook(() => usar())
    await waitFor(() => expect(result.current.tareasLeidas).toBe(true))
    expect(pedidos.some((u) => u.startsWith('/api/teacher/quizzes'))).toBe(true)
    expect(pedidos.some((u) => u.startsWith('/api/quiz/history'))).toBe(false)
    vi.doUnmock('next/navigation')
  })
})
