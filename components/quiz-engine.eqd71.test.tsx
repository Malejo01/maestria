// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumna-1' }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { MOTOR_DEL_CUESTIONARIO as ME, RESPUESTA_NUMERICA as RN } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

/** EQD7.1 · Numérica mal: primero «Respuesta incorrecta» y después la correcta. */
const numerica = { id: 'q1', type: 'numeric', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 2 + 2?', explanation: 'Sumando.', correctAnswer: 4, tolerance: 0 } as unknown as Question
const config = { subject: 'm', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2 } as QuizConfig

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('el orden de la corrección', () => {
  it('el título va antes de la respuesta correcta, una sola vez', async () => {
    act(() => useAppStore.getState().startQuiz(config, [numerica, { ...numerica, id: 'q2' }]))
    render(<QuizEngine />)
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '5' } })
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    const titulo = screen.getByText(ME.respuestaIncorrecta)
    const correctas = screen.getAllByText(RN.respuestaCorrecta, { exact: false })
    expect(correctas).toHaveLength(1)
    expect(titulo.compareDocumentPosition(correctas[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
