// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const { estado, acciones } = vi.hoisted(() => ({
  estado: { activeView: 'results', currentQuiz: {} as Record<string, unknown> },
  acciones: { updateStreak: vi.fn(), updateSubjectAverage: vi.fn(), addWeakPoint: vi.fn(), removeWeakPoint: vi.fn() },
}))

vi.mock('@/lib/store', () => ({
  useAppStore: (selector: (s: unknown) => unknown) => selector({ ...estado, ...acciones }),
}))
vi.mock('./loading-screen', () => ({ LoadingScreen: () => null }))
vi.mock('./quiz-engine', () => ({ QuizEngine: () => null }))
vi.mock('./results-screen', () => ({ ResultsScreen: () => null }))

import { QuizOverlay } from './quiz-overlay'
import { CUESTIONARIO_A_PANTALLA, REPORTAR } from '@/lib/textos'
import { EVENTO_ABRIR_REPORTE } from '@/lib/algo-no-anduvo'

const quiz = (extra: Record<string, unknown> = {}) => ({
  config: { subject: 'mat', subjectName: 'Matemática', nivel: 'Secundario', grado: '2', topics: [{ id: 't1', name: 'Fracciones' }], ...extra },
  startedAt: 111,
  questions: [{}, {}],
  answers: [
    { isCorrect: true, topic: 't1', topicName: 'Fracciones' },
    { isCorrect: false, topic: 't1', topicName: 'Fracciones' },
  ],
})

beforeEach(() => {
  vi.clearAllMocks()
  estado.activeView = 'results'
  estado.currentQuiz = quiz()
})
afterEach(cleanup)

describe('QuizOverlay · «A reforzar» al terminar (LS24, EQC1.3)', () => {
  /** La racha, el promedio y los errores los cuenta `finishQuiz` (lib/store.ts), antes de llegar a los resultados. */
  const nadaMasSeMueve = () => {
    expect(acciones.updateStreak).not.toHaveBeenCalled()
    expect(acciones.updateSubjectAverage).not.toHaveBeenCalled()
    expect(acciones.addWeakPoint).not.toHaveBeenCalled()
  }

  it('no vuelve a contar la racha, el promedio ni los errores que ya contó finishQuiz', () => {
    const { rerender } = render(<QuizOverlay />)
    rerender(<QuizOverlay />)
    nadaMasSeMueve()
    expect(acciones.removeWeakPoint).not.toHaveBeenCalled()
  })

  it('saca de «A reforzar» el tema con todo bien, una sola vez, también con StrictMode', () => {
    estado.currentQuiz = { ...quiz(), answers: [{ isCorrect: true, topic: 't1', topicName: 'Fracciones' }, { isCorrect: false, topic: 't2', topicName: 'Decimales' }] }
    const { rerender } = render(<StrictMode><QuizOverlay /></StrictMode>)
    rerender(<StrictMode><QuizOverlay /></StrictMode>)
    expect(acciones.removeWeakPoint.mock.calls).toEqual([['t1', undefined], ['Fracciones', undefined]])
    nadaMasSeMueve()
  })

  it('dos temas con el mismo nombre: si uno tuvo algo mal, el nombre no se saca', () => {
    estado.currentQuiz = { ...quiz(), answers: [{ isCorrect: false, topic: 't1', topicName: 'Fracciones' }, { isCorrect: true, topic: 't2', topicName: 'Fracciones' }] }
    render(<QuizOverlay />)
    expect(acciones.removeWeakPoint.mock.calls).toEqual([['t2', undefined]])
  })

  it('un tema con algo sin corregir no se agrega ni se saca: todavía no se sabe', () => {
    estado.currentQuiz = {
      ...quiz(),
      answers: [{ isCorrect: true, topic: 't1', topicName: 'Fracciones' }, { isCorrect: false, gradingStatus: 'ungraded', topic: 't1', topicName: 'Fracciones' }],
    }
    render(<QuizOverlay />)
    nadaMasSeMueve()
    expect(acciones.removeWeakPoint).not.toHaveBeenCalled()
  })

  it('la vista previa del docente no mueve nada', () => {
    estado.currentQuiz = { ...quiz({ previewOnly: true }), answers: [{ isCorrect: true, topic: 't1', topicName: 'Fracciones' }] }
    render(<QuizOverlay />)
    nadaMasSeMueve()
    expect(acciones.removeWeakPoint).not.toHaveBeenCalled()
  })
})

describe('QuizOverlay · LS400 · el foco al cerrar', () => {
  it('al terminar y cerrar el cuestionario, el foco vuelve al botón que lo abrió', () => {
    const opener = document.createElement('button')
    opener.textContent = 'Empezar'
    document.body.appendChild(opener)
    opener.focus()
    estado.activeView = 'dashboard'
    const { rerender } = render(<QuizOverlay />)
    estado.activeView = 'quiz'
    rerender(<QuizOverlay />)
    // Mientras está abierto, el foco se fue a otro lado (la pregunta, o <body> porque la app de atrás quedó inerte).
    opener.blur()
    estado.activeView = 'dashboard'
    rerender(<QuizOverlay />)
    expect(document.activeElement).toBe(opener)
    opener.remove()
  })
})

describe('QuizOverlay · COM9b · diálogo modal con el foco atrapado', () => {
  const pagina = () => {
    const app = document.createElement('div')
    app.setAttribute('data-testid', 'app')
    const abrir = document.createElement('button')
    abrir.textContent = 'Empezar práctica'
    app.appendChild(abrir)
    const reporte = document.createElement('div')
    reporte.setAttribute('data-reporte-de-problema', '')
    const boton = document.createElement('button')
    boton.textContent = 'Algo no anduvo'
    reporte.appendChild(boton)
    document.body.append(app, reporte)
    return { app, abrir, reporte }
  }

  it('la capa es un diálogo modal con nombre', () => {
    estado.activeView = 'quiz'
    render(<QuizOverlay />)
    const capa = screen.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
    expect(capa.getAttribute('aria-modal')).toBe('true')
  })

  it('con la capa abierta el resto de la app queda inerte, el botón de reportar sigue usable, y al cerrar todo vuelve', () => {
    const { app, abrir, reporte } = pagina()
    estado.activeView = 'dashboard'
    const { rerender } = render(<QuizOverlay />)
    abrir.focus()
    estado.activeView = 'quiz'
    rerender(<QuizOverlay />)
    expect(app.hasAttribute('inert')).toBe(true)
    expect(reporte.hasAttribute('inert')).toBe(false)
    estado.activeView = 'dashboard'
    rerender(<QuizOverlay />)
    expect(app.hasAttribute('inert')).toBe(false)
    app.remove()
    reporte.remove()
  })

  it('el foco entra en la capa al abrirla y vuelve al botón que la abrió al cerrarla', () => {
    const { app, abrir, reporte } = pagina()
    estado.activeView = 'dashboard'
    const { rerender } = render(<QuizOverlay />)
    abrir.focus()
    estado.activeView = 'quiz'
    rerender(<QuizOverlay />)
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true)
    estado.activeView = 'dashboard'
    rerender(<QuizOverlay />)
    expect(document.activeElement).toBe(abrir)
    app.remove()
    reporte.remove()
  })
})

describe('QuizOverlay · COM9f · el reporte alcanzable dentro del diálogo', () => {
  it('con la capa abierta hay un control de reportar DENTRO del role=dialog, de 44 px como mínimo', () => {
    estado.activeView = 'results'
    render(<QuizOverlay />)
    const capa = screen.getByRole('dialog', { name: CUESTIONARIO_A_PANTALLA.etiqueta })
    const control = screen.getByRole('button', { name: REPORTAR.abrir })
    expect(capa.contains(control)).toBe(true)
    expect(control.className).toContain('min-h-11')
    expect(control.className).toContain('min-w-11')
  })

  it('al activarlo pide abrir el reporte, diciendo a quién devolver el foco', () => {
    estado.activeView = 'results'
    render(<QuizOverlay />)
    const control = screen.getByRole('button', { name: REPORTAR.abrir })
    const pedido = vi.fn()
    window.addEventListener(EVENTO_ABRIR_REPORTE, pedido)
    fireEvent.click(control)
    window.removeEventListener(EVENTO_ABRIR_REPORTE, pedido)
    expect(pedido).toHaveBeenCalledTimes(1)
    expect((pedido.mock.calls[0][0] as CustomEvent).detail.volverA).toBe(control)
  })
})
