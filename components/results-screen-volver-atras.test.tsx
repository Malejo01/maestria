// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/**
 * LS377 · Se sale de los resultados sin cerrarlos (un enlace del encabezado) y el navegador vuelve atrás: la pantalla se monta de nuevo con
 * el mismo cuestionario terminado. No tiene que mandar el resultado otra vez (sería un segundo intento).
 */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } }, status: 'authenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

const { cola } = vi.hoisted(() => {
  const estados = new Map<string, { tipo: string }>()
  return {
    cola: {
      mirar: () => () => {},
      estados,
      estado: (id: string) => estados.get(id),
      suscribir: () => () => {},
      encolar: vi.fn((id: string) => {
        estados.set(id, { tipo: 'guardando' })
        return true
      }),
    },
  }
})
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola, viewerId: 'u1' }) }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig

beforeEach(() => {
  cola.estados.clear()
  cola.encolar.mockClear()
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: '2026-12-12T15:00:00.000Z' } })
  })
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · LS377 · volver atrás con el resultado ya mandado', () => {
  it('montada de nuevo con el mismo cuestionario, no encola otro intento', () => {
    const primera = render(<ResultsScreen />)
    expect(cola.encolar).toHaveBeenCalledTimes(1)
    primera.unmount()
    render(<ResultsScreen />)
    expect(cola.encolar).toHaveBeenCalledTimes(1)
  })
})
