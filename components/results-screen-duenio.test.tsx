// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'

/** EQC6.2 · El resultado de una tarea se manda a nombre de quien la abrió, no de quien el aparato cree que es ahora. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_beto' }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = { subject: 'classroom-3', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, classroomId: 3, assignmentId: 5, duenio: 'guest_ana' } as unknown as QuizConfig

beforeEach(() => {
  window.localStorage.clear()
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: '2026-12-26T15:00:00.000Z' } })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · EQC6.2', () => {
  it('manda el `duenio` que dio el servidor al abrir la tarea', async () => {
    const pedidos: Record<string, unknown>[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes('save-result')) pedidos.push(JSON.parse(init!.body as string))
      return new Response('{}')
    }))
    render(<ResultsScreen />)
    await waitFor(() => expect(pedidos).toHaveLength(1))
    expect(pedidos[0].duenio).toBe('guest_ana')
  })
})
