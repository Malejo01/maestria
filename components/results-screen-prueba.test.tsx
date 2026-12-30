// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQF5 · «Probarlo yo»: no guarda un intento a nombre de la docente y «Probarla de nuevo» repite las mismas preguntas, sin IA. */
const sesion = vi.hoisted(() => ({ rol: 'DOCENTE', status: 'authenticated' }))
const cola = vi.hoisted(() => ({ encolar: vi.fn(() => true), estado: vi.fn(() => undefined), mirar: vi.fn(() => () => {}), suscribir: vi.fn(() => () => {}), rechazados: vi.fn(() => []) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: sesion.status === 'loading' ? null : { user: { id: 'u1', role: sesion.rol } }, status: sesion.status }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola, viewerId: 'u1' }) }))

import { ResultsScreen } from './results-screen'
import { RESULTADOS } from '@/lib/textos'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones', explanation: 'x', options: pregunta.options } as unknown as Answer
const config: QuizConfig = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, teacherQuizId: 4, classroomId: 2 }

function mostrar(extra: Partial<QuizConfig> = {}) {
  act(() => useAppStore.setState({ currentQuiz: { config: { ...config, ...extra }, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: '2026-12-30T10:00:00.000Z' }, activeView: 'results' }))
  render(<ResultsScreen />)
}
const pedidos = vi.fn(async () => new Response('{}', { status: 200 }))
beforeEach(() => {
  sesion.rol = 'DOCENTE'
  sesion.status = 'authenticated'
  cola.encolar.mockClear()
  pedidos.mockClear()
  vi.stubGlobal('fetch', pedidos)
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.unstubAllGlobals()
})

describe('EQF5 · la docente termina de probar su tarea', () => {
  it('lo dice, no lo guarda y no ofrece preguntas nuevas', () => {
    mostrar()
    expect(screen.getByRole('heading', { name: RESULTADOS.prueba.titulo })).toBeTruthy()
    expect(screen.queryByText(RESULTADOS.practica.insignia)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Volver a intentar' })).toBeNull()
    expect(cola.encolar).not.toHaveBeenCalled()
  })

  it('«Probarla de nuevo» abre las mismas preguntas sin llamar a la IA', () => {
    mostrar()
    fireEvent.click(screen.getByRole('button', { name: RESULTADOS.prueba.otraVez }))
    const { currentQuiz, activeView } = useAppStore.getState()
    expect(activeView).toBe('quiz')
    expect(currentQuiz.questions.map((q) => q.id)).toEqual(['q1'])
    expect(currentQuiz.answers).toEqual([])
    expect(pedidos.mock.calls.some((c) => String((c as unknown[])[0]).includes('generate-quiz'))).toBe(false)
  })

  it('un diagnóstico probado no dice que se entregó, y se puede repetir', () => {
    mostrar({ devolucion: 'al_final' })
    expect(screen.getByRole('heading', { name: RESULTADOS.prueba.titulo })).toBeTruthy()
    expect(screen.getByRole('button', { name: RESULTADOS.prueba.otraVez })).toBeTruthy()
  })

  it('si la sesión venció a mitad de la prueba, tampoco se guarda', () => {
    sesion.status = 'unauthenticated'
    sesion.rol = ''
    mostrar({ pruebaDocente: true })
    expect(cola.encolar).not.toHaveBeenCalled()
  })

  it('no mueve la racha, el promedio ni «A reforzar» de la docente; sin la marca, sí', () => {
    const terminar = (extra: Partial<QuizConfig>) => {
      act(() => useAppStore.setState({ currentQuiz: { config: { ...config, ...extra }, questions: [pregunta], currentIndex: 0, answers: [{ ...bien, selectedAnswer: 0, isCorrect: false } as Answer], startedAt: null } }))
      const foto = () => {
        const { usedQuestionIds: _, ...resto } = useAppStore.getState().userProgress
        return JSON.stringify(resto)
      }
      const antes = foto()
      act(() => void useAppStore.getState().finishQuiz())
      return foto() === antes
    }
    expect(terminar({ pruebaDocente: true })).toBe(true)
    expect(terminar({})).toBe(false)
  })

  it('con la sesión sin resolver espera: no guarda antes de saber quién es', () => {
    sesion.status = 'loading'
    mostrar()
    expect(cola.encolar).not.toHaveBeenCalled()
  })

  it('un alumno con el mismo cuestionario guarda como siempre', () => {
    sesion.rol = 'ALUMNO'
    mostrar()
    expect(cola.encolar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: RESULTADOS.prueba.otraVez })).toBeNull()
  })
})
