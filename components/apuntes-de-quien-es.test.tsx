// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQC6.6 · El apunte que sale de «explicame el error» dice de quién es la pantalla; si no entra, la explicación se ve igual. */
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { QuizEngine } from './quiz-engine'
import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { MOTOR_DEL_CUESTIONARIO as ME, PANTALLA_DE_RESULTADOS as PR, RESULTADOS, VENTANA_DE_EXPLICACION as VE } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'x', options: ['cero', 'uno'], correctAnswer: 1 } as unknown as Question
const tarea = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, assignmentId: 12, classroomId: 4, correccionEnServidor: true, tipo: 'tarea', duenio: 'guest_ana' } as unknown as QuizConfig

let apuntes: Record<string, unknown>[] = []
beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  localStorage.clear()
  apuntes = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/corregir')) return new Response(JSON.stringify({ isCorrect: false, pregunta }))
    if (String(url).includes('/api/explain-error')) return new Response(JSON.stringify({ explanation: 'Sumá los numeradores.', tipText: 'Mirá el denominador.' }), { headers: { 'content-type': 'application/json' } })
    if (String(url).includes('/api/user/tips')) {
      apuntes.push(JSON.parse(String(init?.body)))
      return new Response('{"error":"otra persona","codigo":"resultado_de_otra_cuenta"}', { status: 409 })
    }
    return new Response('{}')
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const seVeSinError = async () => {
  await waitFor(() => expect(apuntes).toHaveLength(1))
  expect(apuntes[0].duenio).toBe('guest_ana')
  expect((await screen.findAllByText(/Sumá los numeradores/)).length).toBeGreaterThan(0)
  expect(screen.queryByText(VE.noSeCargo)).toBeNull()
}

describe('EQC6.6 · el apunte dice de quién es', () => {
  it('desde el cuestionario', async () => {
    act(() => {
      useAppStore.getState().setActiveView('quiz')
      useAppStore.getState().startQuiz(tarea, [pregunta])
    })
    render(<QuizEngine />)
    act(() => screen.getAllByRole('radio')[0].click())
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    await act(async () => screen.getByRole('button', { name: ME.explicarConIa }).click())
    await seVeSinError()
  })

  it('desde los resultados', async () => {
    const mal = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: false, topic: 't1', topicName: 'Fracciones', selectedAnswer: 0, correctAnswer: 1, options: ['cero', 'uno'], explanation: '' } as unknown as Answer
    act(() => useAppStore.setState({ currentQuiz: { config: tarea, questions: [pregunta], currentIndex: 0, answers: [mal], startedAt: null } }))
    render(<ResultsScreen />)
    fireEvent.click(screen.getByRole('button', { name: new RegExp(PR.incorrectas) }))
    await act(async () => screen.getByRole('button', { name: RESULTADOS.explicarError }).click())
    await seVeSinError()
  })
})
