// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

/** LS400 · Al llegar a los resultados (la pregunta que tenía el foco ya no está) el foco queda en el título. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig

beforeEach(() => {
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } })
  })
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · LS400 · el foco al llegar', () => {
  it('con el foco perdido en <body>, queda en el título (h1)', () => {
    ;(document.activeElement as HTMLElement | null)?.blur()
    render(<ResultsScreen />)
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
  })

  it('si el foco ya está en un control, no se lo roba', () => {
    const otro = document.createElement('button')
    document.body.appendChild(otro)
    otro.focus()
    render(<ResultsScreen />)
    expect(document.activeElement).toBe(otro)
    otro.remove()
  })
})
