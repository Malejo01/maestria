// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQC1.11 · «Volver a intentar»: si se salió mientras se armaba, la respuesta que llega tarde no reabre nada. */
const toast = vi.hoisted(() => vi.fn())
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))
vi.mock('@/components/quiz-mode-dialog-perezoso', () => ({
  QuizModeDialog: ({ onSelectMode }: { onSelectMode: (modo: string) => void }) => (
    <button type="button" onClick={() => onSelectMode('mixto')}>
      elegir modo de prueba
    </button>
  ),
}))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'F', question: '¿1+1?', explanation: 'x', options: ['1', '2'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'F' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'F' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig

const startQuizReal = useAppStore.getState().startQuiz
const iniciar = vi.fn()
let responder: (r: Response | Error) => Promise<void>

beforeEach(() => {
  toast.mockClear()
  iniciar.mockClear()
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise<Response>((ok, mal) => {
          responder = async (r) => {
            await act(async () => {
              if (r instanceof Error) mal(r)
              else ok(r)
              await new Promise((s) => setTimeout(s, 0))
            })
          }
        }),
    ),
  )
  act(() => useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }, startQuiz: iniciar as never }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => {
    useAppStore.getState().resetQuiz()
    useAppStore.setState({ startQuiz: startQuizReal })
  })
})

function pedir() {
  render(<ResultsScreen />)
  fireEvent.click(screen.getByRole('button', { name: 'elegir modo de prueba' }))
  expect(useAppStore.getState().activeView).toBe('loading')
}
const salir = () => act(() => useAppStore.getState().setActiveView('dashboard'))
const conPreguntas = () => new Response(JSON.stringify({ questions: [pregunta] }), { status: 200 })

describe('ResultsScreen · EQC1.11 · respuesta tardía', () => {
  it('si salió, las preguntas que llegan no abren el cuestionario', async () => {
    pedir()
    salir()
    await responder(conPreguntas())
    expect(iniciar).not.toHaveBeenCalled()
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })

  it('si salió, una falla que llega tarde no lo devuelve a los resultados ni avisa', async () => {
    pedir()
    salir()
    await responder(new TypeError('Failed to fetch'))
    expect(useAppStore.getState().activeView).toBe('dashboard')
    expect(toast).not.toHaveBeenCalled()
  })

  it('si no salió, el cuestionario se abre', async () => {
    pedir()
    await responder(conPreguntas())
    expect(iniciar).toHaveBeenCalledTimes(1)
  })
})
