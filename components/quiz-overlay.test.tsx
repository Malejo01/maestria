// @vitest-environment jsdom
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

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

describe('QuizOverlay · estadísticas al terminar (LS24)', () => {
  it('suma el intento una sola vez, aunque el componente se vuelva a dibujar', () => {
    const { rerender } = render(<QuizOverlay />)
    rerender(<QuizOverlay />)
    rerender(<QuizOverlay />)
    expect(acciones.updateStreak).toHaveBeenCalledTimes(1)
    expect(acciones.updateSubjectAverage).toHaveBeenCalledWith('mat', 5)
    expect(acciones.addWeakPoint).toHaveBeenCalledTimes(1)
  })

  it('con StrictMode (los efectos corren dos veces) tampoco suma doble', () => {
    render(
      <StrictMode>
        <QuizOverlay />
      </StrictMode>,
    )
    expect(acciones.updateStreak).toHaveBeenCalledTimes(1)
  })

  it('un intento nuevo (otro startedAt) sí suma', () => {
    const { rerender } = render(<QuizOverlay />)
    estado.currentQuiz = { ...quiz(), startedAt: 222 }
    rerender(<QuizOverlay />)
    expect(acciones.updateStreak).toHaveBeenCalledTimes(2)
  })

  it('la vista previa del docente no mueve nada', () => {
    estado.currentQuiz = quiz({ previewOnly: true })
    render(<QuizOverlay />)
    expect(acciones.updateStreak).not.toHaveBeenCalled()
    expect(acciones.addWeakPoint).not.toHaveBeenCalled()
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
