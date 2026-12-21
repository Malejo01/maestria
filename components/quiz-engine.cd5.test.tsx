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

describe('CD5 · alcance del aviso y del scroll', () => {
  it('sin aviso no se monta ningún contenedor en la barra', () => {
    act(() => store().startQuiz(config, [q('a'), q('b')]))
    render(<QuizEngine />)
    expect(document.querySelector('[data-aviso-de-la-barra]')).toBeNull()
  })

  it('una tarea de /aula (sin «Me preparo solo») nunca dice «Llegaron N de M»', () => {
    const aula = { ...config, autodidacta: undefined } as unknown as QuizConfig
    act(() => store().startQuiz(aula, [q('a')], { totalEsperado: 5 }))
    render(<QuizEngine />)
    act(() => store().ajustarTotal(aula))
    expect(document.querySelector('[data-preguntas-que-faltan]')).toBeNull()
  })

  it('fuera de «Me preparo solo» no hay scroll a la explicación', () => {
    const aula = { ...config, autodidacta: undefined } as unknown as QuizConfig
    act(() => store().startQuiz(aula, [q('a'), q('b')]))
    render(<QuizEngine />)
    act(() => void screen.getAllByRole('radio')[1].click())
    const original = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.hasAttribute('data-retroalimentacion')) return { top: 300, bottom: 900, left: 0, right: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }
      if (this.hasAttribute('data-quiz-action-bar')) return { top: 700, bottom: 800, left: 0, right: 0, width: 0, height: 100, x: 0, y: 0, toJSON: () => ({}) }
      return original.call(this)
    }
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
    Element.prototype.getBoundingClientRect = original
    expect(window.scrollBy).not.toHaveBeenCalled()
  })
})

describe('CD8 · scroll a la explicación', () => {
  const llamadas: Array<{ el: Element; opts: unknown }> = []
  let originalRect: typeof Element.prototype.getBoundingClientRect
  beforeEach(() => {
    llamadas.length = 0
    Element.prototype.scrollIntoView = function (this: Element, opts?: unknown) {
      llamadas.push({ el: this, opts })
    } as typeof Element.prototype.scrollIntoView
    originalRect = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.hasAttribute('data-quiz-action-bar')) return { top: 700, bottom: 800, left: 0, right: 0, width: 0, height: 100, x: 0, y: 0, toJSON: () => ({}) }
      return originalRect.call(this)
    }
  })
  afterEach(() => {
    Element.prototype.getBoundingClientRect = originalRect
  })
  function responder(cfg: QuizConfig = config) {
    act(() => store().startQuiz(cfg, [q('a'), q('b')]))
    render(<QuizEngine />)
    act(() => void screen.getAllByRole('radio')[1].click())
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
  }

  it('hace scrollIntoView nearest sobre la explicación y compensa la barra', () => {
    responder()
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0].el.hasAttribute('data-retroalimentacion')).toBe(true)
    expect(llamadas[0].opts).toEqual({ block: 'nearest', behavior: 'smooth' })
    expect((llamadas[0].el as HTMLElement).style.scrollMarginBottom).toBe('116px')
  })

  it('con movimiento reducido no anima', () => {
    movimiento.reducido = true
    responder()
    expect(llamadas[0].opts).toEqual({ block: 'nearest', behavior: 'auto' })
  })

  it('fuera de «Me preparo solo» no hay scroll', () => {
    responder({ ...config, autodidacta: undefined } as unknown as QuizConfig)
    expect(llamadas).toHaveLength(0)
  })
})
