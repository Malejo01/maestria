// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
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
    const fetchFalso = vi.fn(async (url: string) => {
      pedidos.push(String(url))
      if (url.startsWith('/api/teacher/programs')) {
        await new Promise((r) => setTimeout(r, 80))
        return new Response(JSON.stringify({ programs: [{ id: 5, name: 'Matemática', level: 'Secundario', degree: '3.º', created_at: new Date().toISOString() }] }))
      }
      return new Response(JSON.stringify({ quizzes: [], attempts: [] }))
    })
    vi.stubGlobal('fetch', fetchFalso)
    renderHook(() => usePanelDocente())
    await waitFor(() => expect(useAppStore.getState().teacherPrograms).toHaveLength(1))
    await new Promise((r) => setTimeout(r, 150))
    expect(pedidos.filter((u) => u.startsWith('/api/teacher/quizzes'))).toHaveLength(1)
    expect(pedidos.filter((u) => u.startsWith('/api/quiz/history'))).toHaveLength(1)
  })
})
