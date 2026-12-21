// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/** CP6 · El invitado del portal (sin sesión ni aula) termina un cuestionario: su borrador no puede quedar tapando la materia. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'invitado-1' }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { almacenDelNavegador, armarBorrador, cargarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = (autodidacta: object) =>
  ({ subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, autodidacta }) as unknown as QuizConfig

function terminarConBorrador(c: QuizConfig) {
  const estado = { config: c, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }
  const borrador = armarBorrador(estado, { ahora: new Date() })
  if (borrador) guardarBorrador(almacenDelNavegador(), 'invitado-1', borrador)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  act(() => {
    useAppStore.setState({ currentQuiz: estado })
  })
  render(<ResultsScreen />)
}

beforeEach(() => window.localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('CP6 · el borrador de un cuestionario terminado sin guardado', () => {
  it('el invitado sin sesión ni aula descarta el borrador de la materia al ver el resultado', () => {
    const c = config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } })
    const estado = { config: c, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }
    const borrador = armarBorrador(estado, { ahora: new Date() })
    expect(borrador?.id).toBe('materia-7')
    terminarConBorrador(c)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'materia-7')).toBeNull()
  })

  it('la práctica libre del invitado también descarta su borrador', () => {
    terminarConBorrador({ subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'practica')).toBeNull()
  })
})
