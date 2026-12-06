// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { usePanelDocente } from './use-panel-docente'
import { EVENTO_EJEMPLO } from './materia-de-ejemplo'
import { useAppStore } from '@/lib/store'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('seccion=materias'),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AQ7 · las materias se releen cuando el ejemplo cambia', () => {
  it('«Ver la demo» arma la materia y el panel la muestra sin recargar', async () => {
    let programas: unknown[] = []
    const fetchFalso = vi.fn(async (url: string) => {
      if (url.startsWith('/api/teacher/programs')) return new Response(JSON.stringify({ programs: programas }))
      return new Response(JSON.stringify({ quizzes: [], tareas: [] }))
    })
    vi.stubGlobal('fetch', fetchFalso)
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(fetchFalso.mock.calls.some(([u]) => String(u).startsWith('/api/teacher/programs'))).toBe(true))
    expect(useAppStore.getState().teacherPrograms).toHaveLength(0)

    programas = [{ id: 5, name: 'Matemática', level: 'Secundario', degree: '3.º', created_at: new Date().toISOString() }]
    act(() => {
      window.dispatchEvent(new Event(EVENTO_EJEMPLO))
    })
    await waitFor(() => expect(useAppStore.getState().teacherPrograms).toHaveLength(1))
    expect(result.current.teacherPrograms).toHaveLength(1)
  })
})
