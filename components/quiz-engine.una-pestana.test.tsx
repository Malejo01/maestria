// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/aulas', useSearchParams: () => new URLSearchParams('') }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))

import { QuizEngine } from './quiz-engine'
import { QuizOverlay } from './quiz-overlay'
import { armarBorrador, cargarBorrador, claveDeBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { claveDeEntrega, claveDeReinicio, marcarEntrega, marcarReinicio, olvidarEntrega } from '@/lib/dos-pestanas'
import { useAppStore } from '@/lib/store'
import { CUESTIONARIO_EMPEZADO as E, OTRA_PESTANA as T } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC15.1 · Con una sola pestaña, ir a otra app y volver no cambia nada. */
const p = (n: number, id = `q${n}`) => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: `Consigna ${n}`, explanation: '', options: ['uno', 'dos'], correctAnswer: 0 }) as unknown as Question
const preguntas = [p(1), p(2), p(3)]
const tarea = { subject: 'classroom-4', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 3, assignmentId: 12, classroomId: 4, duenio: 'guest_ana' } as QuizConfig
const resp = (n: number) => ({ type: 'multiple_choice', questionId: `q${n}`, questionText: `Consigna ${n}`, options: ['uno', 'dos'], selectedAnswer: 1, correctAnswer: 0, isCorrect: false, topic: 't1', topicName: 'Fracciones' }) as unknown as Answer

const guardado = (...n: number[]) => {
  const b = armarBorrador({ config: tarea, questions: preguntas, answers: n.map(resp), currentIndex: n.length, startedAt: '2026-12-27T10:00:00.000Z', pedidas: 3 }, { ahora: new Date() })!
  guardarBorrador(window.localStorage, 'guest_ana', b)
}
const irYVolver = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))
const avisoDelAlmacen = (key: string) => act(() => void window.dispatchEvent(new StorageEvent('storage', { key })))
const boton = (name: string | RegExp) => screen.getByRole('button', { name })
const enMemoria = () => useAppStore.getState().currentQuiz.answers.map((a) => a.questionId)
const enElBorrador = () => cargarBorrador(window.localStorage, 'guest_ana', 'tarea-12')?.answers.map((a) => a.questionId) ?? []
async function responder() {
  act(() => screen.getAllByRole('radio')[0].click())
  await act(async () => boton('Verificar').click())
}
async function siguiente() {
  await act(async () => boton(/Siguiente/).click())
}

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {}
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQC15.1 · una sola pestaña', () => {
  it('dos preguntas seguidas con el mismo id (Repasar hoy) no comparten estado', async () => {
    const repaso = { subject: 'repaso', subjectName: 'Repaso', topics: [], mode: 'practico', questionCount: 2 } as unknown as QuizConfig
    act(() => useAppStore.getState().startQuiz(repaso, [p(1, 'q1'), p(2, 'q1')]))
    render(<QuizEngine />)
    await responder()
    await siguiente()
    expect(screen.getByText('Consigna 2')).toBeTruthy()
    act(() => screen.getAllByRole('radio')[0].click())
    expect(boton('Verificar')).toBeTruthy()
  })

  it.each([
    ['algunas respondidas', [1]],
    ['todas respondidas', [1, 2, 3]],
  ])('ofreciendo retomar (%s), ir y volver no cambia nada', (_, n) => {
    guardado(...n)
    act(() => useAppStore.getState().startQuiz(tarea, preguntas))
    render(<QuizEngine />)
    const antes = useAppStore.getState().currentQuiz
    irYVolver()
    avisoDelAlmacen(claveDeBorrador('guest_ana', 'tarea-12'))
    expect(screen.getByTestId('retomar-cuestionario')).toBeTruthy()
    expect(boton(E.empezarDeNuevo)).toBeTruthy()
    expect(useAppStore.getState().currentQuiz).toBe(antes)
    expect(screen.queryByText(T.todas.titulo)).toBeNull()
  })

  it('en cada pantalla (retomar, a medio escribir, respondida, última, resultados) nada cambia', async () => {
    guardado(1)
    act(() => useAppStore.getState().startQuiz(tarea, preguntas))
    render(<QuizOverlay />)
    const igual = async () => {
      const antes = useAppStore.getState().currentQuiz
      const texto = document.body.textContent
      irYVolver()
      await act(async () => {})
      expect(useAppStore.getState().currentQuiz).toBe(antes)
      expect(document.body.textContent).toBe(texto)
    }
    await igual()
    await act(async () => boton(E.seguir).click())
    act(() => screen.getAllByRole('radio')[1].click())
    await igual()
    expect((screen.getAllByRole('radio')[1] as HTMLElement).getAttribute('aria-checked')).toBe('true')
    await act(async () => boton('Verificar').click())
    await igual()
    await siguiente()
    await responder()
    await igual()
    await act(async () => boton(/resultados/i).click())
    expect(useAppStore.getState().activeView).toBe('results')
    await igual()
  })

  it('en «Ya la entregaste», si el servidor la rechaza y se saca la marca, se puede seguir', () => {
    act(() => useAppStore.getState().startQuiz(tarea, preguntas))
    render(<QuizEngine />)
    marcarEntrega(window.localStorage, 'guest_ana', 'tarea-12', 'alla')
    avisoDelAlmacen(claveDeEntrega('guest_ana', 'tarea-12'))
    expect(screen.getByRole('heading', { name: T.entregada.titulo })).toBeTruthy()
    olvidarEntrega(window.localStorage, 'guest_ana', 'tarea-12', 'alla')
    avisoDelAlmacen(claveDeEntrega('guest_ana', 'tarea-12'))
    expect(screen.getByText('Consigna 1')).toBeTruthy()
  })

  it('si en la otra pestaña se empezó de nuevo, esta no trae de vuelta lo viejo al guardar', async () => {
    act(() => useAppStore.getState().startQuiz(tarea, preguntas))
    render(<QuizEngine />)
    await responder()
    expect(enElBorrador()).toEqual(['q1'])
    window.localStorage.removeItem(claveDeBorrador('guest_ana', 'tarea-12'))
    marcarReinicio(window.localStorage, 'guest_ana', 'tarea-12')
    avisoDelAlmacen(claveDeReinicio('guest_ana', 'tarea-12'))
    await siguiente()
    expect(enElBorrador()).toEqual([])
    await responder()
    expect(enMemoria()).toEqual(['q1', 'q2'])
    expect(enElBorrador()).toEqual(['q2'])
  })

  it('«Empezar de nuevo» avisa a la otra pestaña', async () => {
    guardado(1)
    act(() => useAppStore.getState().startQuiz(tarea, preguntas))
    render(<QuizEngine />)
    act(() => boton(E.empezarDeNuevo).click())
    act(() => boton(E.confirmar.si).click())
    expect(window.localStorage.getItem(claveDeReinicio('guest_ana', 'tarea-12'))).not.toBeNull()
    expect(screen.getByText('Consigna 1')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('radio')[0])
  })
})
