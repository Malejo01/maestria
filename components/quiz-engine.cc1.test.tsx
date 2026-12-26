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
    expect(siguiente.getAttribute('aria-disabled')).toBe('true')
    expect(siguiente.getAttribute('aria-describedby')).toBe(region().id)
  })

  it('al llegar la siguiente, «Siguiente» se habilita y avanza', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    act(() => void store().agregarPreguntas(config, [B]))
    const siguiente = screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement
    expect(siguiente.getAttribute('aria-disabled')).toBeNull()
    expect(region().textContent).toBe(ESPERANDO.yaPodesSeguir)
    act(() => siguiente.click())
    expect(screen.getByText('Segunda pregunta')).toBeTruthy()
    expect(screen.getByText('2/3')).toBeTruthy()
  })

  it('si no hay que esperar, no hay aviso ni botón deshabilitado', () => {
    act(() => store().startQuiz(config, [A, B], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    expect(screen.getByRole('button', { name: /Siguiente/ }).getAttribute('aria-disabled')).toBeNull()
    expect(region().textContent).toBe('')
  })

  it('el stream se corta con menos de N: al ajustar el total la última que llegó cierra con «Ver resultados»', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    expect(screen.getByRole('button', { name: /Siguiente/ }).getAttribute('aria-disabled')).toBe('true')
    act(() => store().ajustarTotal(config))
    const ver = screen.getByRole('button', { name: /Ver resultados/ })
    expect(ver.getAttribute('aria-disabled')).toBeNull()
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
    act(() => void screen.getByRole('button', { name: 'Empezar' }).click())
    act(() => void screen.getAllByRole('radio')[0].click())
    const boton = screen.getByRole('button', { name: /Siguiente/ })
    expect(boton.getAttribute('aria-disabled')).toBe('true')
    expect(region().textContent).toBe(ESPERANDO.siguientePregunta)
    expect(boton.getAttribute('aria-describedby')).toBe(region().id)
    act(() => void store().agregarPreguntas(alFinal, [B]))
    expect(screen.getByRole('button', { name: /Siguiente/ }).getAttribute('aria-disabled')).toBeNull()
  })

  it('mientras espera, «Siguiente» recibe el foco y el clic no avanza (aria-disabled, no disabled)', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    const siguiente = screen.getByRole('button', { name: /Siguiente/ }) as HTMLButtonElement
    expect(siguiente.disabled).toBe(false)
    // Con `disabled` el botón no podría ni recibir el foco: con aria-disabled sí, y lee su motivo.
    act(() => siguiente.focus())
    expect(document.activeElement).toBe(siguiente)
    act(() => siguiente.click())
    expect(screen.getByText('Primera pregunta')).toBeTruthy()
    expect(store().currentQuiz.currentIndex).toBe(0)
  })

  it('al llegar la pregunta la región anuncia «Ya podés seguir»', () => {
    act(() => store().startQuiz(config, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    expect(region().textContent).toBe(ESPERANDO.siguientePregunta)
    act(() => void store().agregarPreguntas(config, [B]))
    expect(region().textContent).toBe(ESPERANDO.yaPodesSeguir)
  })

  it('si terminó con menos de las pedidas de «Me preparo solo»: «Llegaron N de M preguntas.»', () => {
    const solo = { ...config, questionCount: 5, autodidacta: { programId: 7, tipo: 'practica' } } as unknown as QuizConfig
    act(() => store().startQuiz(solo, [A], { totalEsperado: 5 }))
    render(<QuizEngine />)
    expect(document.querySelector('[data-preguntas-que-faltan]')).toBeNull()
    act(() => store().ajustarTotal(solo))
    expect(document.querySelector('[data-preguntas-que-faltan]')?.textContent).toBe(ESPERANDO.llegaronDeTotal(1, 5))
  })

  it('si las preguntas llegaron completas por JSON (sin stream), no hay aviso aunque sean menos que las pedidas', () => {
    const solo = { ...config, questionCount: 5, autodidacta: { programId: 7, tipo: 'practica' } } as unknown as QuizConfig
    act(() => store().startQuiz(solo, [A]))
    render(<QuizEngine />)
    expect(document.querySelector('[data-preguntas-que-faltan]')).toBeNull()
  })

  it('retomado desde un borrador guardado a mitad del stream: «Se guardaron N de M preguntas; seguís con esas.»', () => {
    act(() => store().retomarQuiz({ config, questions: [A, B], answers: [], currentIndex: 0, startedAt: null, retomadoDe: 5 }))
    render(<QuizEngine />)
    expect(document.querySelector('[data-preguntas-que-faltan]')?.textContent).toBe('Se guardaron 2 de 5 preguntas; seguís con esas.')
    // Sin stream vivo no se espera nada: la última de las guardadas cierra.
    expect(store().currentQuiz.totalEsperado).toBeUndefined()
  })
})

describe('QuizEngine · CC1 · el reloj del simulacro no corre mientras espera a la IA', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] }))
  afterEach(() => vi.useRealTimers())

  it('con la pregunta sin responder el reloj corre aunque la siguiente no haya llegado', () => {
    const simulacro = { ...config, limiteMinutos: 2 } as QuizConfig
    act(() => store().startQuiz(simulacro, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    act(() => void vi.advanceTimersByTime(30_000))
    expect(screen.getByText('01:30')).toBeTruthy()
  })

  it('30 s de espera (ya respondió y la IA no entregó) no se descuentan de los 2 minutos', () => {
    const simulacro = { ...config, limiteMinutos: 2 } as QuizConfig
    act(() => store().startQuiz(simulacro, [A], { totalEsperado: 3 }))
    render(<QuizEngine />)
    responder()
    expect(screen.getByText('02:00')).toBeTruthy()
    // La IA todavía arma la siguiente: el reloj está quieto.
    act(() => void vi.advanceTimersByTime(30_000))
    expect(screen.getByText('02:00')).toBeTruthy()
    expect(store().currentQuiz.pausadoDesde).toBeTypeOf('number')
    // Llega: el tiempo sigue desde donde estaba.
    act(() => void store().agregarPreguntas(simulacro, [B]))
    expect(store().currentQuiz.pausadoDesde).toBeUndefined()
    act(() => void vi.advanceTimersByTime(10_000))
    expect(screen.getByText('01:50')).toBeTruthy()
  })
})
