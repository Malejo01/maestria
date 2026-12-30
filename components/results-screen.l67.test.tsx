// @vitest-environment jsdom
import { afterEach, describe, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L67-2 · Lo que pide «Reintentar» desde los resultados llega al modelo. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
const toast = vi.hoisted(() => vi.fn())
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))
// El diálogo de modos se reemplaza por un botón que elige «mixto»: lo que se prueba es lo que pasa con la respuesta.
vi.mock('@/components/quiz-mode-dialog-perezoso', () => ({
  QuizModeDialog: ({ onSelectMode }: { onSelectMode: (modo: string) => void }) => (
    <button type="button" onClick={() => onSelectMode('mixto')}>
      elegir modo de prueba
    </button>
  ),
}))

import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'
import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('L67-2 · ResultsScreen · «Reintentar»', () => {
  it('la materia, el tema, el año, el nivel y la pregunta anterior llegan al modelo', async () => {
    act(() => {
      useAppStore.setState({ currentQuiz: { config: { ...config, nivel: 'Secundario', grado: '4to Año' }, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } })
    })
    const f = vi.fn(async (..._: unknown[]) => new Response('{"questions":[]}'))
    vi.stubGlobal('fetch', f)
    render(<ResultsScreen />)
    fireEvent.click(screen.getByRole('button', { name: 'elegir modo de prueba' }))
    await waitFor(() => cuerpoMandado(f, '/api/generate-quiz'))
    esperarEnElPedido(await pedidoAlModelo('/api/generate-quiz', cuerpoMandado(f, '/api/generate-quiz')), 'Matemática', 'Fracciones', '4º Año', 'Secundario', pregunta.question)
  })
})
