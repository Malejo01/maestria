// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { usePanelDocente } from './use-panel-docente'
import { useAppStore } from '@/lib/store'
import { EVENTO_EJEMPLO } from './materia-de-ejemplo'

const h = vi.hoisted(() => {
  const replace = vi.fn()
  // El router de Next es estable entre renders: el doble también.
  return { consulta: '', replace, router: { push: vi.fn(), replace } }
})
vi.mock('next/navigation', () => ({
  useRouter: () => h.router,
  useSearchParams: () => new URLSearchParams(h.consulta),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { role: 'DOCENTE' } }, status: 'authenticated' }),
}))

const programa = (id: number, name: string) => ({ id, name, level: 'Secundario', degree: '3.º', created_at: new Date().toISOString() })

function conProgramas(programas: unknown[]) {
  vi.stubGlobal('fetch', async (url: string) =>
    url.startsWith('/api/teacher/programs') ? new Response(JSON.stringify({ programs: programas })) : new Response(JSON.stringify({ quizzes: [], tareas: [] })),
  )
}

beforeEach(() => {
  h.replace.mockClear()
  h.consulta = ''
  useAppStore.setState({ teacherPrograms: [] })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS27 · lo que el panel toma de la URL', () => {
  it('?crear=materia abre el asistente y saca el parámetro de la URL, una sola vez', async () => {
    conProgramas([])
    h.consulta = 'seccion=materias&crear=materia'
    const { result, rerender } = renderHook(() => usePanelDocente(), { wrapper: StrictMode })
    await waitFor(() => expect(result.current.showOnboardingModal).toBe(true))
    expect(h.replace).toHaveBeenCalledTimes(1)
    expect(h.replace).toHaveBeenCalledWith('/teacher?seccion=materias')
    // Ya sin el parámetro (la URL se limpió), cerrar el asistente no lo vuelve a abrir.
    h.consulta = 'seccion=materias'
    rerender()
    act(() => result.current.setShowOnboardingModal(false))
    rerender()
    expect(result.current.showOnboardingModal).toBe(false)
    expect(h.replace).toHaveBeenCalledTimes(1)
  })

  it('sin ?crear=materia no abre nada', async () => {
    conProgramas([])
    h.consulta = 'seccion=materias'
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(result.current.teacherPrograms).toBeDefined())
    expect(result.current.showOnboardingModal).toBe(false)
    expect(h.replace).not.toHaveBeenCalled()
  })

  it('&materia=<id> deja elegida esa materia cuando llegan las materias', async () => {
    conProgramas([programa(5, 'Matemática'), programa(6, 'Lengua')])
    h.consulta = 'seccion=tareas&armar=1&materia=6'
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(result.current.selectedSubject?.programId).toBe(6))
    // Elegir otra después se respeta (no se vuelve a pisar con la de la URL).
    act(() => result.current.setActiveSubject('teacher-5'))
    expect(result.current.selectedSubject?.programId).toBe(5)
  })

  it('LS27b · releer la lista entre la elección del docente y el chequeo no vuelve a pisarla con la de la URL', async () => {
    let lecturas = 0
    vi.stubGlobal('fetch', async (url: string) => {
      if (url.startsWith('/api/teacher/programs')) {
        lecturas += 1
        return new Response(JSON.stringify({ programs: [programa(5, 'Matemática'), programa(6, 'Lengua')] }))
      }
      return new Response(JSON.stringify({ quizzes: [], tareas: [] }))
    })
    h.consulta = 'seccion=tareas&armar=1&materia=6'
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(result.current.selectedSubject?.programId).toBe(6))
    act(() => result.current.setActiveSubject('teacher-5'))
    const antes = lecturas
    // El ejemplo cambió: el panel relee las materias (lista nueva, mismas materias).
    act(() => {
      window.dispatchEvent(new Event(EVENTO_EJEMPLO))
    })
    await waitFor(() => expect(lecturas).toBeGreaterThan(antes))
    await act(async () => {
      // Espera fija a propósito: se afirma que la materia elegida NO se pisa con la relectura; no hay evento que esperar.
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(result.current.selectedSubject?.programId).toBe(5)
  })

  it('armando con una sola materia, entra directo a ella', async () => {
    conProgramas([programa(9, 'Historia')])
    h.consulta = 'seccion=tareas&armar=1'
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(result.current.selectedSubject?.programId).toBe(9))
  })

  it('armando con dos materias, no elige ninguna', async () => {
    conProgramas([programa(5, 'Matemática'), programa(6, 'Lengua')])
    h.consulta = 'seccion=tareas&armar=1'
    const { result } = renderHook(() => usePanelDocente())
    await waitFor(() => expect(result.current.teacherPrograms.length).toBe(2))
    expect(result.current.selectedSubject).toBeUndefined()
  })
})
