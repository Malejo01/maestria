// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { act, cleanup, render, screen } from '@testing-library/react'
import { ESPERANDO } from '@/lib/textos'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { Question, QuizConfig } from '@/lib/types'

/** CC1 · Las preguntas llegan por stream: la espera, el corte con menos de N y el cierre. */
const config = { subject: 'autodidacta-7', subjectName: 'Matemática', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 3 } as unknown as QuizConfig
const q = (id: string, texto: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: texto, explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0 }) as Question
const A = q('a', 'Primera pregunta')
const B = q('b', 'Segunda pregunta')
const C = q('c', 'Tercera pregunta')

const store = () => useAppStore.getState()
function responder() {
  act(() => void screen.getAllByRole('radio')[0].click())
  act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
}
const region = () => document.querySelector('[data-quiz-action-bar] [role="status"]') as HTMLElement

beforeEach(() => vi.stubGlobal('confirm', () => true))
afterEach(() => {
  cleanup()
  act(() => store().resetQuiz())
  vi.unstubAllGlobals()
})

describe('QuizEngine · CC1 · preguntas por stream', () => {
  it('el contador usa el total esperado, no las que llegaron', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    expect(screen.getByText('1/3')).toBeTruthy()
  })

  it('si el alumno va más rápido: «Armando la siguiente…» en la región viva (montada antes, vacía) y «Siguiente» deshabilitado con su motivo', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    // La región ya está montada y vacía antes de que haga falta (se anuncia cuando se llena).
    expect(region()).toBeTruthy()
    expect(region().textContent).toBe('')
    responder()
    expect(region().textContent).toBe(ESPERANDO.siguientePregunta)
    const siguiente = screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement
    expect(siguiente.disabled).toBe(true)
    expect(siguiente.getAttribute('aria-describedby')).toBe(region().id)
  })

  it('al llegar la siguiente, «Siguiente» se habilita y avanza', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    act(() => void store().agregarPreguntas(config, [B]))
    const siguiente = screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement
    expect(siguiente.disabled).toBe(false)
    expect(region().textContent).toBe('')
    act(() => siguiente.click())
    expect(screen.getByText('Segunda pregunta')).toBeTruthy()
    expect(screen.getByText('2/3')).toBeTruthy()
  })

  it('si no hay que esperar, no hay aviso ni botón deshabilitado', () => {
    act(() => store().startQuiz(config, [A, B], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    expect((screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement).disabled).toBe(false)
    expect(region().textContent).toBe('')
  })

  it('el stream se corta con menos de N: al ajustar el total la última que llegó cierra con «Ver resultados»', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    expect((screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement).disabled).toBe(true)
    act(() => store().ajustarTotal(config))
    const ver = screen.getByRole('button', { name: /Ver resultados/ }) as HTMLButtonElement
    expect(ver.disabled).toBe(false)
    act(() => ver.click())
    expect(store().activeView).toBe('results')
    expect(store().currentQuiz.questions).toHaveLength(1)
  })

  it('con todas las preguntas llegadas y ajustado el total, la última termina como siempre', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    act(() => void store().agregarPreguntas(config, [B, C]))
    act(() => store().ajustarTotal(config))
    responder()
    act(() => void screen.getByRole('button', { name: /Siguiente/ }).click())
    responder()
    act(() => void screen.getByRole('button', { name: /Siguiente/ }).click())
    responder()
    expect(screen.getByRole('button', { name: /Ver resultados/ })).toBeTruthy()
  })

  it('sin devolución hasta el final: contestar espera a la siguiente (botón deshabilitado, con el aviso) y sigue cuando llega', () => {
    const alFinal = { ...config, devolucion: 'al_final' } as QuizConfig
    act(() => store().startQuiz(alFinal, [A], { totalEsperado: 2 }))
    render(<QuizEngine />)
    // El aviso de «diagnóstico» va antes de la primera pregunta.
    act(() => void screen.getByRole('button').click())
    act(() => void screen.getAllByRole('radio')[0].click())
    const boton = screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    expect(region().textContent).toBe(ESPERANDO.siguientePregunta)
    expect(boton.getAttribute('aria-describedby')).toBe(region().id)
    act(() => void store().agregarPreguntas(alFinal, [B]))
    expect((screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement).disabled).toBe(false)
  })
})
