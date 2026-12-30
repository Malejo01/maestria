// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
let movimientoReducido = false
vi.mock('framer-motion', async (original) => ({ ...(await original<typeof import('framer-motion')>()), useReducedMotion: () => movimientoReducido }))
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { useExplicacionBajoLaBarra } from '@/hooks/use-explicacion-bajo-la-barra'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { MOTOR_DEL_CUESTIONARIO as T, VEREDICTO } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

/** L63 · Si el título de la devolución queda debajo de la barra (un gráfico la empuja), la barra ofrece «Ver la explicación». */
const config = (extra: Partial<QuizConfig> = {}) =>
  ({ subject: 's', subjectName: 'Matemática', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 2, ...extra }) as unknown as QuizConfig
const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0 }) as Question
const store = () => useAppStore.getState()
const rect = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) })

let titulo = rect(900, 930)
const llamadas: Array<{ el: Element; opts: unknown }> = []
let original: typeof Element.prototype.getBoundingClientRect

beforeEach(() => {
  movimientoReducido = false
  titulo = rect(900, 930)
  llamadas.length = 0
  Element.prototype.scrollIntoView = function (this: Element, opts?: unknown) {
    llamadas.push({ el: this, opts })
  } as typeof Element.prototype.scrollIntoView
  original = Element.prototype.getBoundingClientRect
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.hasAttribute('data-quiz-action-bar')) return rect(700, 800)
    if (this.tagName === 'H3' && this.closest('[data-retroalimentacion]')) return titulo
    return original.call(this)
  }
})
afterEach(() => {
  Element.prototype.getBoundingClientRect = original
  cleanup()
  act(() => store().resetQuiz())
})

const esperar = (ms: number) => act(() => new Promise<void>((listo) => setTimeout(listo, ms)))
/** El hook mide cuando el scroll lleva un rato quieto. */
const quieto = () => esperar(300)
const desplazar = () => act(() => void window.dispatchEvent(new Event('scroll')))
const responder = async (extra: Partial<QuizConfig> = {}, opcion = 0) => {
  act(() => store().startQuiz(config(extra), [q('a'), q('b')]))
  render(<QuizEngine />)
  act(() => void screen.getAllByRole('radio')[opcion].click())
  act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
  await quieto()
}
const boton = () => screen.queryByRole('button', { name: T.verLaExplicacion })

describe('QuizEngine · L63 · «Ver la explicación»', () => {
  it('con el título debajo de la barra aparece el botón, arriba de «Siguiente» (acertando y errando)', async () => {
    for (const opcion of [0, 1]) {
      await responder({}, opcion)
      const ver = boton()!
      expect(ver, `opción ${opcion}`).not.toBeNull()
      expect(ver.closest('[data-quiz-action-bar]')).not.toBeNull()
      const siguiente = screen.getByRole('button', { name: new RegExp(T.siguiente) })
      expect(ver.compareDocumentPosition(siguiente) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      cleanup()
      act(() => store().resetQuiz())
    }
  })

  it('con el título a la vista no aparece, y antes de responder tampoco', async () => {
    titulo = rect(400, 430)
    await responder()
    expect(boton()).toBeNull()
    cleanup()
    act(() => store().startQuiz(config(), [q('a')]))
    render(<QuizEngine />)
    expect(boton()).toBeNull()
  })

  it('al tocarlo baja hasta la tarjeta, deja el foco en su título y desaparece cuando ya se ve', async () => {
    await responder()
    llamadas.length = 0
    act(() => void boton()!.click())
    const bajada = llamadas.find((l) => l.el.hasAttribute('data-retroalimentacion'))!
    expect(bajada.opts).toMatchObject({ block: 'start', behavior: 'smooth' })
    expect(document.activeElement?.tagName).toBe('H3')
    titulo = rect(120, 150)
    desplazar()
    await quieto()
    expect(boton()).toBeNull()
  })

  it('con movimiento reducido baja sin animación', async () => {
    movimientoReducido = true
    await responder()
    llamadas.length = 0
    act(() => void boton()!.click())
    expect(llamadas.find((l) => l.el.hasAttribute('data-retroalimentacion'))!.opts).toMatchObject({ behavior: 'auto' })
  })

  it('el alto del propio botón no lo hace aparecer y desaparecer: se mide contra la barra sin él', async () => {
    await responder()
    const ver = boton()!
    const medir = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this === ver.parentElement) return rect(640, 684)
      if (this.hasAttribute('data-quiz-action-bar')) return rect(648, 800)
      return medir.call(this)
    }
    titulo = rect(660, 690) // tapado por la barra con botón, a la vista sin él
    desplazar()
    await quieto()
    expect(boton()).toBeNull()
  })

  it('mientras la pantalla se está desplazando sola no aparece: se mide cuando el scroll terminó', async () => {
    act(() => store().startQuiz(config(), [q('a'), q('b')]))
    render(<QuizEngine />)
    act(() => void screen.getAllByRole('radio')[0].click())
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
    for (let paso = 0; paso < 5; paso++) {
      desplazar()
      await esperar(60)
      expect(boton(), `paso ${paso}`).toBeNull()
    }
    titulo = rect(400, 430) // el desplazamiento automático la dejó a la vista
    await quieto()
    expect(boton()).toBeNull()
  })

  it('`scrollend` mide en el acto', async () => {
    titulo = rect(400, 430)
    await responder()
    titulo = rect(900, 930)
    act(() => void window.dispatchEvent(new Event('scrollend')))
    expect(boton()).not.toBeNull()
  })

  it('con la explicación vacía no aparece', async () => {
    act(() => store().startQuiz(config(), [{ ...q('a'), explanation: '   ' }]))
    render(<QuizEngine />)
    act(() => void screen.getAllByRole('radio')[0].click())
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
    await quieto()
    expect(boton()).toBeNull()
  })

  it('si tenía el foco y desaparece porque se bajó a mano, el foco va al título de la tarjeta', async () => {
    await responder()
    act(() => boton()!.focus())
    titulo = rect(120, 150)
    desplazar()
    await quieto()
    expect(boton()).toBeNull()
    expect(document.activeElement?.tagName).toBe('H3')
  })
})

/** BAJA de l40d: una corta sin explicación igual puede tener qué leer, la devolución de la IA. */
describe('QuizEngine · L63 · corta con devolución de la IA y explicación vacía', () => {
  afterEach(() => vi.unstubAllGlobals())
  const corta = { id: 'c', type: 'short_answer', topic: 't1', topicName: 'T', question: '¿Cómo se llaman?', explanation: '', acceptedAnswers: ['focos'] } as unknown as Question
  const contestar = async (correccion: { isCorrect: boolean; feedback?: string }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => correccion }))
    act(() => store().startQuiz(config(), [corta]))
    render(<QuizEngine />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'los puntos de referencia' } })
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
    await quieto()
  }

  it('errada con devolución: aparece', async () => {
    await contestar({ isCorrect: false, feedback: 'No son puntos cualesquiera.' })
    expect(boton()).not.toBeNull()
  })

  it('sin devolución, o acertada (su tarjeta no la muestra): no hay nada que ir a ver', async () => {
    await contestar({ isCorrect: false })
    expect(boton()).toBeNull()
    cleanup()
    act(() => store().resetQuiz())
    await contestar({ isCorrect: true, feedback: 'Bien.' })
    expect(boton()).toBeNull()
  })
})

const linea = () => document.querySelector<HTMLElement>('[data-resultado-en-la-barra]')

/** ux84-5b · Con la devolución abajo, a 390 la opción marcada también queda tapada: la barra dice cómo le fue. */
describe('QuizEngine · L63 · el resultado en la barra', () => {
  it('dice si acertó o no, encima de «Ver la explicación», sin revelar la respuesta', async () => {
    for (const [opcion, texto] of [[0, VEREDICTO.correcto], [1, `${VEREDICTO.incorrecto}. ${T.marcaste('B')}`]] as const) {
      await responder({}, opcion)
      const l = linea()!
      expect(l, texto).not.toBeNull()
      // El veredicto y, si erró, lo que marcó (queda bajo la barra y solo se ve la correcta en verde). La correcta no se nombra nunca.
      expect(l.textContent).toBe(texto)
      expect(l.closest('[data-quiz-action-bar]')).not.toBeNull()
      expect(l.compareDocumentPosition(boton()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      cleanup()
      act(() => store().resetQuiz())
    }
  })

  it('el lector lo oye una sola vez: la anuncia la región viva y la línea va oculta para él', async () => {
    await responder()
    expect(linea()!.getAttribute('aria-hidden')).toBe('true')
    expect(document.querySelector('[data-veredicto]')!.textContent).toBe(VEREDICTO.correcto)
  })

  it('«Marcaste la …» es solo de la opción múltiple errada', async () => {
    const vf = { id: 'v', type: 'true_false', topic: 't1', topicName: 'T', question: '¿Sí?', explanation: 'x', correctAnswer: true } as unknown as Question
    act(() => store().startQuiz(config(), [vf]))
    render(<QuizEngine />)
    act(() => void screen.getByRole('radio', { name: /Falso/ }).click())
    act(() => void screen.getByRole('button', { name: 'Verificar' }).click())
    await quieto()
    expect(linea()!.textContent).toBe(VEREDICTO.incorrecto)
  })

  it('con la devolución a la vista no está', async () => {
    titulo = rect(400, 430)
    await responder()
    expect(linea()).toBeNull()
  })

  it('el alto que suman la línea y el botón no cuenta al medir', async () => {
    await responder()
    const bloque = linea()!.parentElement!
    const medir = Element.prototype.getBoundingClientRect
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this === bloque) return rect(600, 684)
      if (this.hasAttribute('data-quiz-action-bar')) return rect(608, 800)
      return medir.call(this)
    }
    titulo = rect(660, 690) // tapado por la barra crecida, a la vista con la barra de siempre
    desplazar()
    await quieto()
    expect(boton()).toBeNull()
  })
})

/** La corrección de una corta que se reintenta cambia la tarjeta sin que nadie toque el scroll. */
describe('useExplicacionBajoLaBarra · vuelve a medir', () => {
  let alCambiarDeTamano: (() => void) | null = null
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(avisar: () => void) {
          alCambiarDeTamano = avisar
        }
        observe() {}
        disconnect() {}
      },
    )
    document.body.innerHTML = '<div data-retroalimentacion><h3>t</h3></div><div data-quiz-action-bar></div>'
    titulo = rect(400, 430)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
    alCambiarDeTamano = null
  })

  it('cuando cambia el estado de la corrección', async () => {
    const { result, rerender } = renderHook(({ estado }) => useExplicacionBajoLaBarra(true, 0, estado, false), { initialProps: { estado: 'null' } })
    await quieto()
    expect(result.current.tapada).toBe(false)
    titulo = rect(900, 930)
    rerender({ estado: 'true' })
    await quieto()
    expect(result.current.tapada).toBe(true)
  })

  it('cuando la tarjeta cambia de tamaño', async () => {
    const { result } = renderHook(() => useExplicacionBajoLaBarra(true, 0, 'true', false))
    await quieto()
    titulo = rect(900, 930)
    act(() => alCambiarDeTamano!())
    await quieto()
    expect(result.current.tapada).toBe(true)
  })
})
