// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/**
 * LS144 · «Reintentar» pide un cuestionario nuevo a /api/generate-quiz. Un 4xx/5xx no es un cuestionario: aunque el cuerpo del error
 * traiga preguntas, no se arranca nada, y el aviso es el de «no se armó» (no el de «revisá tu conexión», que es para cuando no hubo respuesta).
 */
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

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 } as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig

let iniciar: ReturnType<typeof vi.fn>
beforeEach(() => {
  toast.mockClear()
  iniciar = vi.fn()
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }, startQuiz: iniciar as never })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

async function reintentar() {
  render(<ResultsScreen />)
  fireEvent.click(screen.getByRole('button', { name: 'elegir modo de prueba' }))
}

describe('ResultsScreen · LS144 · Reintentar con una respuesta que falla', () => {
  it('con 200 y la cantidad de preguntas pedida arranca el cuestionario nuevo (control)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [pregunta] }), { status: 200 })))
    await reintentar()
    await waitFor(() => expect(iniciar).toHaveBeenCalledTimes(1))
    expect(toast).not.toHaveBeenCalled()
  })

  it('con un 500 cuyo cuerpo parece traer las preguntas, NO arranca nada y avisa que no se armó', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ questions: [pregunta], error: 'falló' }), { status: 500 })))
    await reintentar()
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(iniciar).not.toHaveBeenCalled()
    expect(toast.mock.calls[0][0]).toMatchObject({ title: 'No pudimos armar el cuestionario nuevo' })
  })

  it('con un 502 que no es JSON dice «probá de nuevo en un rato», no «revisá tu conexión»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })))
    await reintentar()
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast.mock.calls[0][0]).toMatchObject({ description: 'Probá de nuevo en un rato.' })
    expect(iniciar).not.toHaveBeenCalled()
  })

  it('sin red sigue diciendo «revisá tu conexión»', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }))
    await reintentar()
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1))
    expect(toast.mock.calls[0][0]).toMatchObject({ description: 'Revisá tu conexión y probá de nuevo.' })
  })
})
