// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/** EQC1.6 · En una tarea, el encabezado dice una sola cosa: el título, sin una insignia que lo repita. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { RESULTADOS } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const q = (id: string) => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: id, explanation: 'x', options: ['0', '1'], correctAnswer: 1 }) as Question
const resp = (id: string, bien: boolean) =>
  ({ questionId: id, type: 'multiple_choice', selectedAnswer: bien ? 1 : 0, correctAnswer: 1, isCorrect: bien, questionText: id, topic: 't1', topicName: 'Fracciones' }) as unknown as Answer

function encabezado(bien: number, extra: object, respuestaDe: (id: string, i: number) => Answer = (id, i) => resp(id, i < bien)) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  const ids = ['a', 'b', 'c', 'd', 'e']
  const config = { subject: 'classroom-1', subjectName: 'Matemática', nivel: 'Secundario', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 5, ...extra } as unknown as QuizConfig
  act(() => useAppStore.setState({ currentQuiz: { config, questions: ids.map(q), currentIndex: 4, answers: ids.map(respuestaDe), startedAt: null } }))
  render(<ResultsScreen />)
  return document.querySelector('header')!
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · EQC1.6 · el encabezado', () => {
  it.each([1, 4, 5])('una tarea con %i de 5: título y bajada, sin insignia', (bien) => {
    const h = encabezado(bien, { assignmentId: 9, classroomId: 1, tipo: 'tarea' })
    expect(h.querySelector('h1')?.textContent).toBeTruthy()
    expect(h.querySelector('span')).toBeNull()
  })

  const sinCalificar = (id: string) => ({ ...resp(id, false), gradingStatus: 'ungraded' }) as unknown as Answer

  it.each([
    ['sin nada corregido', 5],
    ['con una parte corregida', 2],
  ])('una tarea entregada %s: «Tarea entregada», sin insignia que lo repita', (_caso, pendientes) => {
    const h = encabezado(5, { assignmentId: 9, classroomId: 1 }, (id, i) => (i < pendientes ? sinCalificar(id) : resp(id, true)))
    expect(h.querySelector('h1')?.textContent).toBe('Tarea entregada')
    expect(h.querySelector('span')).toBeNull()
  })

  it('una práctica sigue diciendo que terminó', () => {
    expect(encabezado(4, {}).textContent).toContain(RESULTADOS.practica.insignia)
  })
})
