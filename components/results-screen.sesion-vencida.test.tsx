// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/**
 * LS479b · La pantalla de resultados dice qué pasó con el resultado cuando la sesión venció: a una cuenta, que queda guardado en el
 * dispositivo y se manda al volver a entrar; a un invitado, que no se pudo guardar (no tiene cuenta a la que volver).
 */
const sesion = vi.hoisted(() => ({ status: 'authenticated' as 'authenticated' | 'unauthenticated' }))
const estadoDeLaCola = vi.hoisted(() => ({ valor: { tipo: 'sesion-vencida' } as { tipo: string } }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: sesion.status }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({
  usePendientesDeGuardado: () => ({
    cola: { mirar: () => () => {}, estado: () => estadoDeLaCola.valor, encolar: vi.fn(() => true), reintentarTodos: vi.fn() },
    viewerId: 'u1',
  }),
}))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { GUARDADO_DEL_RESULTADO as T, PANTALLA_DE_ANTES } from '@/lib/textos'
import type { QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['1/2', '1'], correctAnswer: 1 } as unknown as Question
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' }
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, classroomId: 3 } as unknown as QuizConfig

beforeEach(() => {
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien as never], startedAt: null } })
  })
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

const region = (c: HTMLElement) => c.querySelector('[role="status"]')?.textContent ?? ''

describe('ResultsScreen · LS479b · el estado de «sesión vencida» se ve en la pantalla de resultados', () => {
  it('una cuenta lee que queda guardado y se manda al volver a entrar', () => {
    sesion.status = 'authenticated'
    estadoDeLaCola.valor = { tipo: 'sesion-vencida' }
    const { container } = render(<ResultsScreen />)
    expect(container.textContent).toContain(T.sesionVencida)
    expect(container.textContent).not.toContain(T.sesionVencidaInvitado)
  })

  it('un invitado NO lee que se manda solo: lee que no se pudo guardar', () => {
    sesion.status = 'unauthenticated'
    estadoDeLaCola.valor = { tipo: 'sesion-vencida' }
    const { container } = render(<ResultsScreen />)
    expect(container.textContent).toContain(T.sesionVencidaInvitado)
    expect(container.textContent).not.toContain('se manda solo')
    void region
  })

  it('un resultado de otra cuenta muestra solo la pantalla de otra persona (EQC7.3)', () => {
    sesion.status = 'authenticated'
    estadoDeLaCola.valor = { tipo: 'de-otra-cuenta' }
    const { container } = render(<ResultsScreen />)
    expect(container.textContent).toContain(PANTALLA_DE_ANTES.titulo)
  })
})
