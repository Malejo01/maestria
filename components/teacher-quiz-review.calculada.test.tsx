// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { EditorDePregunta } from './teacher-quiz-review'
import { ETIQUETAS_ACCESIBLES } from '@/lib/textos'
import type { CalculatedQuestion } from '@/lib/types'

/** LS337b · El mínimo y el máximo de cada variable se anuncian distinto: «Mínimo de a», «Máximo de a». */
const pregunta: CalculatedQuestion = {
  id: 'c1',
  topic: 't',
  topicName: 'Tema',
  type: 'calculated',
  question: 'Si a vale 3 y b vale 4, ¿cuánto es a + b?',
  plantilla: 'Si a vale {a} y b vale {b}, ¿cuánto es a + b?',
  formula: '{a} + {b}',
  variables: [
    { name: 'a', min: 1, max: 5 },
    { name: 'b', min: 2, max: 9 },
  ],
  valores: { a: 3, b: 4 },
  correctAnswer: 7,
  tolerance: 0.01,
  explanation: '',
} as unknown as CalculatedQuestion

afterEach(cleanup)

describe('editor de pregunta calculada · rango de cada variable', () => {
  it('cada extremo tiene su propio nombre accesible', () => {
    render(<EditorDePregunta question={pregunta} onChange={() => {}} />)
    for (const v of ['a', 'b']) {
      expect(screen.getByRole('textbox', { name: ETIQUETAS_ACCESIBLES.rangoDeVariable.minimo(v) })).toBeTruthy()
      expect(screen.getByRole('textbox', { name: ETIQUETAS_ACCESIBLES.rangoDeVariable.maximo(v) })).toBeTruthy()
    }
    expect(ETIQUETAS_ACCESIBLES.rangoDeVariable.minimo('a')).not.toBe(ETIQUETAS_ACCESIBLES.rangoDeVariable.maximo('a'))
  })
})
