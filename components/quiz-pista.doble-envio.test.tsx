// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { act, cleanup, render, screen } from '@testing-library/react'
import { QuizPista } from './quiz-pista'
import { base } from '@/lib/pregunta-alumno.ejemplos'
import type { Question } from '@/lib/types'

const pregunta = { ...base, id: 'q1', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B'], correctAnswer: 0 } as Question
const tarea = { assignmentId: 7, tipo: 'tarea' as const, pistasEnTareas: true }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** LS454 · «Pedir una pista» gasta una llamada de IA: dos clics seguidos piden una sola. */
describe('QuizPista · doble clic', () => {
  it('un solo POST a /api/quiz/pista', async () => {
    const f = vi.fn(() => new Promise<Response>(() => {}))
    vi.stubGlobal('fetch', f)
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    const boton = screen.getByRole('button', { name: /Pedir una pista/ })
    await act(async () => {
      boton.click()
      boton.click()
    })
    expect(f).toHaveBeenCalledTimes(1)
  })
})
