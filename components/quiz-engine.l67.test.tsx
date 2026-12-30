// @vitest-environment jsdom
/** L67-2 · Lo que el cuestionario manda a corregir una respuesta corta y a explicar un error llega entero al modelo. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, it, vi } from 'vitest'
import { cuerpoMandado, esperarEnElPedido, pedidoAlModelo } from '@/tests/ayudas/contrato-ia'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { MOTOR_DEL_CUESTIONARIO as ME } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

const config = { subject: 'geo', subjectName: 'Geometría analítica', nivel: 'Secundario', grado: '4to Año', topics: [{ id: 't1', name: 'La parábola' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig
const base = { id: 'q1', topic: 't1', topicName: 'La parábola', explanation: 'x' }

const empezar = (pregunta: unknown) => {
  const f = vi.fn(async (..._: unknown[]) => Response.json({ error: 'x' }, { status: 500 }))
  vi.stubGlobal('fetch', f)
  act(() => useAppStore.getState().startQuiz(config, [pregunta as Question]))
  render(<QuizEngine />)
  return f
}

afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.unstubAllGlobals()
})

describe('L67-2 · el cuestionario', () => {
  it('respuesta corta: la pregunta, lo que escribió, la materia y el año llegan al modelo', async () => {
    const f = empezar({ ...base, type: 'short_answer', question: '¿Qué es el foco de una parábola?', acceptedAnswers: ['un punto fijo'] })
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'es algo que está adentro de la curva' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }))
    await waitFor(() => cuerpoMandado(f, '/api/quiz/grade-short-answer'))
    const pedido = await pedidoAlModelo('/api/quiz/grade-short-answer', cuerpoMandado(f, '/api/quiz/grade-short-answer'))
    // Sin `materia` la ruta corrige como «la materia», sin la mirada propia de la asignatura.
    esperarEnElPedido(pedido, 'Geometría analítica', '¿Qué es el foco', 'es algo que está adentro de la curva', 'un punto fijo', '4º Año')
  })

  it('«Explicar mi error»: la pregunta, lo elegido, la correcta, la materia, el tema y el año llegan al modelo', async () => {
    const f = empezar({ ...base, type: 'multiple_choice', question: '¿Dónde está el vértice?', options: ['(2; −4)', '(4; 0)'], correctAnswer: 0 })
    fireEvent.click(screen.getByRole('radio', { name: /4; 0/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }))
    fireEvent.click(await screen.findByRole('button', { name: ME.explicarConIa }))
    await waitFor(() => cuerpoMandado(f, '/api/explain-error'))
    esperarEnElPedido(await pedidoAlModelo('/api/explain-error', cuerpoMandado(f, '/api/explain-error')), '¿Dónde está el vértice?', '(4; 0)', '(2; −4)', 'MATERIA: Geometría analítica', 'TEMA: La parábola', '4º Año')
  })
})
