// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/** DB3 · En el iPhone, la invitada del portal no recibe «Agregala a tu pantalla de inicio»; con cuenta, igual que hoy. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
const sesion = vi.hoisted(() => ({ estado: 'unauthenticated' as 'unauthenticated' | 'authenticated' }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: sesion.estado === 'authenticated' ? { user: { id: 'u1', name: 'Ana' } } : null, status: sesion.estado }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'
const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = (autodidacta: object) =>
  ({ subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, autodidacta }) as unknown as QuizConfig

function montar(c: QuizConfig) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  act(() => {
    useAppStore.setState({ currentQuiz: { config: c, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } })
  })
  return render(<ResultsScreen />)
}

describe('DB3 · instalar la app desde los resultados, en el iPhone', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }), configurable: true })
  })
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPHONE)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    sesion.estado = 'unauthenticated'
    act(() => useAppStore.getState().resetQuiz())
  })

  it('la invitada del portal en el iPhone no ve la oferta', () => {
    const { container } = montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    expect(container.querySelector('[data-instalar]')).toBeNull()
  })

  it('con cuenta, en el iPhone, la oferta sigue como hoy', () => {
    sesion.estado = 'authenticated'
    const { container } = montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    expect(container.querySelector('[data-instalar]')).not.toBeNull()
  })
})
