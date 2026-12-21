// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { render, screen, cleanup, act } from '@testing-library/react'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { resultadoPorTema } from '@/lib/autodidacta'
import type { MultipleChoiceQuestion, QuizConfig } from '@/lib/types'

/**
 * BW4 · El diagnóstico de «Me preparo solo» y del portal corrige y explica después de cada pregunta
 * (devolución inmediata, como el cuestionario), pero sigue midiendo la primera respuesta: sin Revancha.
 * Lo que se guarda y el puntaje no cambian.
 */
const diagnostico: QuizConfig = {
  subject: 'autodidacta-7',
  subjectName: 'Matemática',
  topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Decimales' }],
  mode: 'mixto',
  questionCount: 2,
  autodidacta: { programId: 7, tipo: 'diagnostico' },
}

const q1: MultipleChoiceQuestion = {
  id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?',
  explanation: 'Las mitades suman un entero.', options: ['0', '1', '2', '1/4'], correctAnswer: 1,
}
const q2: MultipleChoiceQuestion = {
  id: 'q2', type: 'multiple_choice', topic: 't2', topicName: 'Decimales', question: '¿Cuánto es 0,5 + 0,5?',
  explanation: 'Medio más medio es uno.', options: ['0,1', '1,0', '5', '0,25'], correctAnswer: 1,
}

function elegir(texto: string, boton: string) {
  act(() => {
    screen.getAllByRole('radio').filter((b) => b.textContent?.includes(texto))[0].click()
  })
  act(() => {
    screen.getByRole('button', { name: boton }).click()
  })
}

beforeEach(() => {
  vi.stubGlobal('confirm', () => true)
  // CD5 (loop6): al mostrar la explicación el motor la acerca a la vista; jsdom no trae `scrollIntoView`.
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.unstubAllGlobals()
})

describe('BW4 · el diagnóstico corrige y explica', () => {
  it('después de responder muestra si está mal, la explicación y «Explicar con IA», sin Revancha', () => {
    act(() => useAppStore.getState().startQuiz(diagnostico, [q1, q2]))
    render(<QuizEngine />)
    // Sin el aviso de «sin ayuda ni devolución»: ya no es de corrido.
    expect(screen.queryByRole('button', { name: 'Empezar' })).toBeNull()

    elegir('2', 'Verificar')
    expect(screen.getByText(q1.explanation)).toBeTruthy()
    expect(screen.queryAllByText(/Explicar con IA/).length).toBeGreaterThan(0)
    expect(screen.queryAllByText(/revancha/i)).toHaveLength(0)
  })

  it('al acertar, también muestra la corrección y la explicación', () => {
    act(() => useAppStore.getState().startQuiz(diagnostico, [q1, q2]))
    render(<QuizEngine />)
    elegir('1', 'Verificar')
    expect(screen.getByText('Correcto')).toBeTruthy()
    expect(screen.getByText(q1.explanation)).toBeTruthy()
    expect(screen.queryAllByText(/revancha/i)).toHaveLength(0)
  })

  it('el resultado no cambia: se guarda la primera respuesta y el puntaje es el de siempre', () => {
    act(() => useAppStore.getState().startQuiz(diagnostico, [q1, q2]))
    render(<QuizEngine />)
    elegir('2', 'Verificar') // mal
    act(() => screen.getByRole('button', { name: /Siguiente/ }).click())
    elegir('1,0', 'Verificar') // bien
    const { answers } = useAppStore.getState().currentQuiz
    expect(answers.map((a) => a.isCorrect)).toEqual([false, true])
    expect(answers.map((a) => a.topicName)).toEqual(['Fracciones', 'Decimales'])
    // Lo que se guarda por tema (de donde salen los niveles) es lo mismo que sin corrección.
    expect(resultadoPorTema(answers)).toEqual([
      { tema: 'Fracciones', correctas: 0, total: 1 },
      { tema: 'Decimales', correctas: 1, total: 1 },
    ])
  })
})
