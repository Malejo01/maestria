// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'

/** LS12 · El papel picado: movimiento reducido (no se crea nada) y desmontaje (no queda nada agendado). */
const m = vi.hoisted(() => ({ reducido: false, reset: vi.fn(), create: vi.fn(), lanzar: vi.fn() }))
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), useReducedMotion: () => m.reducido }))
vi.mock('canvas-confetti', () => {
  const global = Object.assign(m.lanzar, { create: m.create, reset: m.reset })
  m.create.mockImplementation(() => Object.assign(vi.fn(), { reset: m.reset }))
  return { default: global }
})
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'F', question: '¿1+1?', explanation: 'x', options: ['0', '1', '2', '3'], correctAnswer: 2 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 2, correctAnswer: 2, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'F', explanation: 'x', options: pregunta.options } as unknown as Answer
const config: QuizConfig = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'F' }], mode: 'practico', questionCount: 1, assignmentId: 12, classroomId: 4 }

function mostrar() {
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } })
  })
  return render(<ResultsScreen />)
}

beforeEach(() => {
  vi.useFakeTimers()
  m.reducido = false
  m.reset.mockClear()
  m.create.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · papel picado (LS12)', () => {
  it('con movimiento reducido no se crea el lienzo de la librería ni se lanza nada', async () => {
    m.reducido = true
    mostrar()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500)
    })
    expect(m.create).not.toHaveBeenCalled()
    expect(m.lanzar).not.toHaveBeenCalled()
  })

  it('al desmontar se corta todo: se limpia el lienzo y no se agenda ningún cuadro más', async () => {
    const { unmount } = mostrar()
    // La librería se carga con import() dinámico: hay que esperar a que llegue.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(m.create).toHaveBeenCalledTimes(1)
    unmount()
    expect(m.reset).toHaveBeenCalled()
    const lanzado = m.create.mock.results[0].value as ReturnType<typeof vi.fn>
    const antes = lanzado.mock.calls.length
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(lanzado.mock.calls.length).toBe(antes)
  })

  it('si la librería no carga, la pantalla sigue en pie', async () => {
    m.create.mockImplementationOnce(() => {
      throw new Error('no cargó')
    })
    const { container } = mostrar()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100)
    })
    expect(container.firstChild).toBeTruthy()
  })
})
