// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

/** CC1 · Si el stream se cortó con menos de las pedidas, el resultado se calcula sobre las que llegaron. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: id, explanation: 'x', options: ['a', 'b'], correctAnswer: 0 }) as Question
const resp = (id: string, ok: boolean) => ({ questionId: id, type: 'multiple_choice', selectedAnswer: ok ? 0 : 1, correctAnswer: 0, isCorrect: ok, questionText: id, topic: 't1', topicName: 'T' }) as unknown as Answer
const config = { subject: 'autodidacta-7', subjectName: 'Mate', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 10, autodidacta: { programId: 7, tipo: 'practica' } } as unknown as QuizConfig

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · CC1 · cortado con menos de N', () => {
  it('calcula sobre las 3 recibidas, no sobre las 10 pedidas', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    const c = config
    act(() => {
      useAppStore.getState().startQuiz(c, [q('a')], { totalEsperado: 10 })
      useAppStore.getState().agregarPreguntas(c, [q('b'), q('c')])
      useAppStore.getState().ajustarTotal(c)
      useAppStore.getState().answerQuestion(resp('a', true))
      useAppStore.getState().answerQuestion(resp('b', true))
      useAppStore.getState().answerQuestion(resp('c', false))
    })
    render(<ResultsScreen />)
    // Es una práctica sin nota: el resumen dice «2 de 3 bien», no «2 de 10».
    expect(screen.getByText('2 de 3 bien')).toBeTruthy()
    expect(screen.queryByText(/ de 10 bien/)).toBeNull()
    // CD5: y el resultado dice que es sobre las que llegaron.
    expect(document.querySelector('[data-llegaron-de]')?.textContent).toBe('Llegaron 3 de 10 preguntas: el resultado es sobre esas 3.')
    expect(useAppStore.getState().finishQuiz().total).toBe(3)
  })
})
