// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { ERRORES } from '@/lib/textos'
import { useAppStore } from '@/lib/store'

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }), toast }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams('seccion=materias'),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
}))

import { usePanelDocente } from './use-panel-docente'

/** LS392 · Borrar una materia o un cuestionario y que falle: antes no pasaba nada (ni aviso) y la pantalla parecía rota. */
let borrado: () => Response
const PROGRAMA = { id: 5, name: 'Matemática', level: 'Secundario', degree: '3.º', created_at: new Date().toISOString() }

beforeEach(() => {
  toast.mockClear()
  borrado = () => new Response('{}', { status: 500 })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return borrado()
    if (url.startsWith('/api/teacher/programs')) return new Response(JSON.stringify({ programs: [PROGRAMA] }))
    return new Response(JSON.stringify({ quizzes: [], tareas: [] }))
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('usePanelDocente · LS392 · borrar con error', () => {
  it('un cuestionario que el servidor no borra: avisa y sigue en la lista', async () => {
    const { result } = renderHook(() => usePanelDocente())
    await act(async () => {
      await result.current.handleDeleteQuiz(77)
    })
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive', title: ERRORES.borrarCuestionario.titulo }))
  })

  it('un cuestionario con la red caída: avisa con el texto de «sin conexión»', async () => {
    borrado = () => {
      throw new TypeError('Failed to fetch')
    }
    const { result } = renderHook(() => usePanelDocente())
    await act(async () => {
      await result.current.handleDeleteQuiz(77)
    })
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: ERRORES.borrarCuestionario.titulo, description: ERRORES.sinConexion }))
  })

  it('borrado bien: no avisa nada', async () => {
    borrado = () => new Response('{}', { status: 200 })
    const { result } = renderHook(() => usePanelDocente())
    await act(async () => {
      await result.current.handleDeleteQuiz(77)
    })
    expect(toast).not.toHaveBeenCalled()
  })

  it('una materia que el servidor no borra: avisa, y la materia y el diálogo siguen', async () => {
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(useAppStore.getState().teacherPrograms).toHaveLength(1))
    act(() => result.current.handleSubjectChange('teacher-5'))
    await act(async () => {
      await result.current.handleDeleteActiveProgram()
    })
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive', title: ERRORES.borrarMateria.titulo }))
    expect(useAppStore.getState().teacherPrograms).toHaveLength(1)
  })

  it('una materia con la red caída: el mismo aviso', async () => {
    borrado = () => {
      throw new TypeError('Failed to fetch')
    }
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(useAppStore.getState().teacherPrograms).toHaveLength(1))
    act(() => result.current.handleSubjectChange('teacher-5'))
    await act(async () => {
      await result.current.handleDeleteActiveProgram()
    })
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: ERRORES.borrarMateria.titulo, description: ERRORES.sinConexion }))
  })
})
