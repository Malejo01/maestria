// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

const cola = vi.hoisted(() => ({ encolar: vi.fn(() => true), estado: vi.fn(() => undefined), mirar: vi.fn(() => () => {}), suscribir: vi.fn(() => () => {}) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/aulas', useSearchParams: () => new URLSearchParams('') }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola, viewerId: 'guest_ana' }) }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))

import { QuizOverlay } from './quiz-overlay'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC15.4 · En los resultados se puede elegir «Seguir donde estaba» de una práctica ya respondida entera: también se guarda. */
const p = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'T', question: 'x', explanation: '', options: ['uno', 'dos'], correctAnswer: 0 } as unknown as Question
const r = { type: 'multiple_choice', questionId: 'q1', questionText: 'x', options: ['uno', 'dos'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, topic: 't1', topicName: 'T', explanation: '' } as unknown as Answer
const config = (subject: string) => ({ subject, subjectName: subject, topics: [], mode: 'practico', questionCount: 1, classroomId: 3 }) as unknown as QuizConfig
const terminar = (subject: string, startedAt: string) =>
  act(() => {
    useAppStore.getState().retomarQuiz({ config: config(subject), questions: [p], answers: [r], currentIndex: 0, startedAt })
    useAppStore.getState().finishQuiz()
    useAppStore.getState().setActiveView('results')
  })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQC15.4 · de unos resultados a otros', () => {
  it('los segundos también se guardan', () => {
    Element.prototype.scrollIntoView = vi.fn()
    window.scrollTo = vi.fn()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    render(<QuizOverlay />)
    terminar('Matemática', '2026-12-27T10:00:00.000Z')
    terminar('Historia', '2026-12-27T09:00:00.000Z')
    expect(cola.encolar).toHaveBeenCalledTimes(2)
  })
})
