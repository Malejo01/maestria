// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { useAppStore } from '@/lib/store'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC6.4 · Mis tareas en un celular compartido: el avance es el de la lista, la recarga se explica y no se pide lo que no hay. */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))
// Lo que la pestaña recuerda es de quien entró antes.
vi.mock('@/lib/viewer-cliente', () => ({ obtenerViewerId: async () => 'guest_ana', viewerIdConocido: () => 'guest_ana' }))

const tarea = (extra: Record<string, unknown> = {}) => ({ id: 1, state: 'disponible', title: 'Tarea 1', createdAt: '2026-12-01T10:00:00.000Z', questionCount: 2, attemptsUsed: 0, maxAttempts: null, opensAt: null, dueAt: null, ...extra })
const aula = (t: object) => ({ id: 3, status: 'open', subjectName: 'Matemática', teacherName: 'Irina de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [t] })
const viewer = { id: 'guest_beto', isGuest: false, displayName: 'Beto' }
const montar = (t: object = tarea()) => render(<MisAulas inicial={{ classrooms: [aula(t)] as never, viewer }} />)

let pedidos: string[] = []
beforeEach(() => {
  pedidos = []
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    pedidos.push(String(url))
    if (/\/assignments\/\d+$/.test(String(url))) return Response.json({ assignment: { duenio: 'guest_carla', id: 1, questions: [] } })
    if (String(url).includes('/resultado')) return Response.json({ cerrado: false })
    return Response.json({ classrooms: [aula(tarea())], viewer })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('el avance del borrador', () => {
  const sembrar = (duenio: string) => {
    const config = { subject: 'classroom-3', subjectName: 'Matemática', topics: [], mode: 'practico', questionCount: 2, assignmentId: 1, classroomId: 3 } as unknown as QuizConfig
    const preguntas = ['q1', 'q2'].map((id) => ({ id, type: 'multiple_choice', topic: 't', topicName: 'T', question: id, explanation: '', options: ['1', '2'] })) as unknown as Question[]
    const respuesta = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 0, isCorrect: true, topic: 't', topicName: 'T', questionText: 'q1' } as unknown as Answer
    guardarBorrador(window.localStorage, duenio, armarBorrador({ config, questions: preguntas, answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!)
  }

  it('no muestra «Seguir» con lo de quien la pestaña recuerda', async () => {
    sembrar('guest_ana')
    montar()
    await act(async () => {
      await vaciarPromesas()
    })
    expect(screen.queryByRole('button', { name: new RegExp(T.seguir) })).toBeNull()
  })

  it('muestra el de la persona de la lista', async () => {
    sembrar('guest_beto')
    montar()
    expect(await screen.findByRole('button', { name: new RegExp(T.seguir) })).toBeTruthy()
  })
})

describe('después de recargar porque la lista era de otra persona', () => {
  it('lo dice una vez', async () => {
    const recargar = vi.fn()
    const vista = montar()
    expect(screen.queryByText(T.otraPersona)).toBeNull()
    vi.stubGlobal('location', { ...window.location, reload: recargar })
    fireEvent.click(screen.getByRole('button', { name: new RegExp(T.empezar) }))
    await waitFor(() => expect(recargar).toHaveBeenCalled())
    vista.unmount()

    const despues = montar()
    expect((await screen.findAllByText(T.otraPersona)).length).toBeGreaterThan(0)
    despues.unmount()

    montar()
    await act(async () => {
      await vaciarPromesas()
    })
    expect(screen.queryByText(T.otraPersona)).toBeNull()
  })
})

describe('el resultado del diagnóstico', () => {
  it.each([
    [0, 0],
    [1, 1],
  ])('con %i intentos hechos se pide %i veces', async (attemptsUsed, veces) => {
    montar(tarea({ tipo: 'diagnostico', attemptsUsed, maxAttempts: 1 }))
    await act(async () => {
      await vaciarPromesas()
    })
    expect(pedidos.filter((u) => u.includes('/resultado'))).toHaveLength(veces)
  })
})
