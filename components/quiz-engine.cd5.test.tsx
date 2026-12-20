// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
const movimiento = vi.hoisted(() => ({ reducido: false }))
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), useReducedMotion: () => movimiento.reducido }))
import { act, cleanup, render, screen } from '@testing-library/react'
import { ESPERANDO } from '@/lib/textos'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { Question, QuizConfig } from '@/lib/types'

/** CD5 · El aviso del corte con peso (Aviso del sistema) y el scroll hasta la explicación. */
const config = { subject: 'autodidacta-7', subjectName: 'Matemática', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 5, autodidacta: { programId: 7, tipo: 'practica' } } as unknown as QuizConfig
const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0 }) as Question
const store = () => useAppStore.getState()

beforeEach(() => {
  movimiento.reducido = false
  window.scrollBy = vi.fn() as unknown as typeof window.scrollBy
})
afterEach(() => {
  cleanup()
  act(() => store().resetQuiz())
})

describe('CD5 · la nota durante la práctica', () => {
  it('es un aviso del sistema (región con nombre), no una nota gris', () => {
    act(() => store().startQuiz(config, [q('a')], { totalEsperado: 5 }))
    render(<QuizEngine />)
    act(() => store().ajustarTotal(config))
    const nota = document.querySelector('[data-preguntas-que-faltan]') as HTMLElement
    expect(nota.textContent).toBe(ESPERANDO.llegaronDeTotal(1, 5))
    expect(nota.className).not.toContain('nota')
    expect(screen.getByRole('status', { name: ESPERANDO.etiquetaPreguntasQueFaltan })).toBeTruthy()
  })
})

describe('CD5 · scroll a la explicación', () => {
  function responder(cajaBottom: number, barraTop: number) {
    act(() => store().startQuiz(config, [q('a'), q('b')]))
    render(<QuizEngine />)
    act(() => void screen.getAllByRole('radio')[1].click())
    const original = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.hasAttribute('data-retroalimentacion')) return { top: 300, bottom: cajaBottom, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }
      if (this.hasAttribute('data-quiz-action-bar')) return { top: barraTop, bottom: barraTop + 100, left: 0, right: 0, width: 0, height: 100, x: 0, y: 0, toJSON: () => ({}) }
      return original.call(this)
    }
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
    Element.prototype.getBoundingClientRect = original
  }

  it('si la barra la tapa, baja lo que falta con animación', () => {
    responder(760, 700)
    expect(window.scrollBy).toHaveBeenCalledWith({ top: 76, behavior: 'smooth' })
  })

  it('con movimiento reducido baja sin animar', () => {
    movimiento.reducido = true
    responder(760, 700)
    expect(window.scrollBy).toHaveBeenCalledWith({ top: 76, behavior: 'auto' })
  })

  it('si ya se ve, no se mueve', () => {
    responder(500, 700)
    expect(window.scrollBy).not.toHaveBeenCalled()
  })
})
