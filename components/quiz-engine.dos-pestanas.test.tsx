// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))

import { QuizEngine } from './quiz-engine'
import { armarBorrador, cargarBorrador, claveDeBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { claveDeEntrega, marcarEntrega } from '@/lib/dos-pestanas'
import { useAppStore } from '@/lib/store'
import { CUESTIONARIO_EMPEZADO, OTRA_PESTANA as T } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC15.1 · La misma tarea en dos pestañas. */
const p = (n: number) => ({ id: `q${n}`, type: 'short_answer', topic: 't1', topicName: 'Fracciones', question: `Consigna ${n}`, explanation: '', acceptedAnswers: [] }) as unknown as Question
const preguntas = [p(1), p(2), p(3)]
const tarea = { subject: 'classroom-4', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 3, assignmentId: 12, classroomId: 4, correccionEnServidor: true, duenio: 'guest_ana' } as QuizConfig
const resp = (n: number) => ({ type: 'short_answer', questionId: `q${n}`, userAnswer: `allá ${n}`, isCorrect: true, topic: 't1', topicName: 'Fracciones' }) as unknown as Answer
const clave = claveDeBorrador('guest_ana', 'tarea-12')

/** Lo que escribe la otra pestaña, con su aviso. */
function laOtraResponde(...n: number[]) {
  const borrador = armarBorrador({ config: tarea, questions: preguntas, answers: n.map(resp), currentIndex: n.length, startedAt: null }, { ahora: new Date() })!
  guardarBorrador(window.localStorage, 'guest_ana', borrador)
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: clave })))
}
const respondidas = () => useAppStore.getState().currentQuiz.answers.map((a) => a.questionId)

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
  act(() => useAppStore.getState().startQuiz(tarea, preguntas))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQC15.1 · dos pestañas', () => {
  it('suma lo respondido en la otra, lo dice, y no toca lo que se está escribiendo', async () => {
    render(<QuizEngine />)
    const campo = screen.getByRole('textbox') as HTMLTextAreaElement
    fireEvent.change(campo, { target: { value: 'a medio escribir' } })
    laOtraResponde(2)
    expect(respondidas()).toEqual(['q2'])
    expect(screen.getByRole('textbox')).toBe(campo)
    expect(campo.value).toBe('a medio escribir')
    expect(await screen.findByText(T.sumadas)).toBeTruthy()
  })

  it('si la de la pantalla ya se respondió allá, pasa a la que falta', () => {
    render(<QuizEngine />)
    laOtraResponde(1)
    expect(screen.getByText('Consigna 2')).toBeTruthy()
    expect(screen.queryByText('Consigna 1')).toBeNull()
  })

  it('al volver a mirar la pestaña se entera aunque no haya llegado el aviso', () => {
    render(<QuizEngine />)
    const borrador = armarBorrador({ config: tarea, questions: preguntas, answers: [resp(1)], currentIndex: 1, startedAt: null }, { ahora: new Date() })!
    guardarBorrador(window.localStorage, 'guest_ana', borrador)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(respondidas()).toEqual(['q1'])
  })

  it('con todo respondido allá no entrega sola: ofrece ver los resultados', () => {
    render(<QuizEngine />)
    laOtraResponde(1, 2, 3)
    expect(screen.getByRole('heading', { name: T.todas.titulo })).toBeTruthy()
    expect(useAppStore.getState().activeView).toBe('quiz')
    fireEvent.click(screen.getByRole('button', { name: T.todas.ver }))
    expect(useAppStore.getState().activeView).toBe('results')
    expect(respondidas()).toEqual(['q1', 'q2', 'q3'])
  })

  it('entregada en la otra: no deja seguir ni reescribe el borrador, y lleva a Mis tareas', () => {
    render(<QuizEngine />)
    marcarEntrega(window.localStorage, 'guest_ana', 'tarea-12', 'intento-de-alla')
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: claveDeEntrega('guest_ana', 'tarea-12') })))
    expect(screen.getByRole('heading', { name: T.entregada.titulo })).toBeTruthy()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(cargarBorrador(window.localStorage, 'guest_ana', 'tarea-12')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.volverAMisTareas }))
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })

  it('una entrega anterior (otro intento, ya estaba al abrir) no molesta', () => {
    marcarEntrega(window.localStorage, 'guest_ana', 'tarea-12', 'intento-viejo')
    render(<QuizEngine />)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(screen.getByRole('textbox')).toBeTruthy()
  })
})
