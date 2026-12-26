// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { act, cleanup, render, screen } from '@testing-library/react'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { Question, QuizConfig } from '@/lib/types'

/** COM9b · El cuestionario no ocupa todo el ancho y, al mostrar la explicación, el enunciado sigue a la vista. */
const config = { subject: 'autodidacta-7', subjectName: 'Matemática', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 5, autodidacta: { programId: 7, tipo: 'practica' } } as unknown as QuizConfig
const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0 }) as Question
const store = () => useAppStore.getState()
const rect = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) })

afterEach(() => {
  cleanup()
  act(() => store().resetQuiz())
})

describe('QuizEngine · COM9b · ancho', () => {
  it('el contenido va centrado y con ancho máximo (a 1280 px no mide la ventana entera)', () => {
    act(() => store().startQuiz(config, [q('a'), q('b')]))
    render(<QuizEngine />)
    const contenido = screen.getByRole('main').firstElementChild as HTMLElement
    expect(contenido.className).toContain('mx-auto')
    expect(contenido.className).toContain('w-full')
    expect(contenido.className).toContain('max-w-2xl')
  })
})

describe('QuizEngine · COM9b · el enunciado no queda tapado al mostrar la explicación', () => {
  const llamadas: Array<{ el: Element; opts: unknown }> = []
  let original: typeof Element.prototype.getBoundingClientRect
  beforeEach(() => {
    llamadas.length = 0
    Element.prototype.scrollIntoView = function (this: Element, opts?: unknown) {
      llamadas.push({ el: this, opts })
    } as typeof Element.prototype.scrollIntoView
    original = Element.prototype.getBoundingClientRect
  })
  afterEach(() => {
    Element.prototype.getBoundingClientRect = original
    document.querySelector('[data-intruso]')?.remove()
  })
  const responder = (medidas: Record<string, ReturnType<typeof rect>>) => {
    // Un <header> de la página de atrás, antes en el documento: no tiene que confundirse con el encabezado del cuestionario.
    const intruso = document.createElement('header')
    intruso.setAttribute('data-intruso', '')
    document.body.prepend(intruso)
    act(() => store().startQuiz(config, [q('a'), q('b')]))
    render(<QuizEngine />)
    act(() => void screen.getAllByRole('radio')[1].click())
    Element.prototype.getBoundingClientRect = function (this: Element) {
      for (const [attr, r] of Object.entries(medidas)) if (this.hasAttribute(attr) || false) return r
      return original.call(this)
    }
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
  }

  it('si bajar hasta la explicación sacaría el enunciado por arriba de la barra, se alinea el enunciado', () => {
    responder({ 'data-quiz-action-bar': rect(700, 800), 'data-retroalimentacion': rect(400, 1100), 'data-enunciado': rect(100, 250), 'data-quiz-header': rect(0, 60), 'data-intruso': rect(-2000, -1000) })
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0].el.hasAttribute('data-enunciado')).toBe(true)
    expect(llamadas[0].opts).toMatchObject({ block: 'start' })
  })

  it('si entran las dos cosas, se sigue mostrando la explicación como antes', () => {
    responder({ 'data-quiz-action-bar': rect(700, 800), 'data-retroalimentacion': rect(300, 600), 'data-enunciado': rect(100, 250), 'data-quiz-header': rect(0, 60) })
    expect(llamadas).toHaveLength(1)
    expect(llamadas[0].el.hasAttribute('data-retroalimentacion')).toBe(true)
    expect(llamadas[0].opts).toMatchObject({ block: 'nearest' })
  })
})
