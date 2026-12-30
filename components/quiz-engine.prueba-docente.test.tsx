// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/** EQF5 · «Probarlo yo» queda marcado al empezar, venga de donde venga: si después vence la sesión, sigue siendo una prueba. */
const sesion = vi.hoisted(() => ({ rol: 'DOCENTE' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'u1', role: sesion.rol } }, status: 'authenticated' }) }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { Question, QuizConfig } from '@/lib/types'

const config: QuizConfig = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 1, teacherQuizId: 4 }
const pregunta = { id: 'a', type: 'multiple_choice', topic: 't1', topicName: 'T', question: '¿?', explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0 } as Question
const marcada = (rol: string, extra: Partial<QuizConfig> = {}) => {
  sesion.rol = rol
  act(() => useAppStore.getState().startQuiz({ ...config, ...extra }, [pregunta]))
  render(<QuizEngine />)
  return useAppStore.getState().currentQuiz.config?.pruebaDocente
}

afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQF5 · la marca de la prueba', () => {
  it('la docente que prueba su cuestionario queda marcada', () => {
    expect(marcada('DOCENTE')).toBe(true)
  })
  it('un alumno, o una tarea mandada, no', () => {
    expect(marcada('ALUMNO')).toBeUndefined()
    cleanup()
    expect(marcada('DOCENTE', { assignmentId: 9 })).toBeUndefined()
  })
})
