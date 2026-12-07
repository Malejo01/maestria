// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MultipleChoiceInput } from './multiple-choice-input'
import type { MultipleChoiceQuestion } from '@/lib/types'

afterEach(cleanup)

const pregunta: MultipleChoiceQuestion = {
  id: 'q1',
  type: 'multiple_choice',
  topic: 't1',
  topicName: 'Fracciones',
  question: '¿Cuánto es la mitad de un tercio?',
  explanation: '1/6.',
  options: ['$\\frac{a}{b}$', '$\\frac{1}{6}$', 'Mariana', '$\\sqrt{x}$'],
  correctAnswer: 1,
}

describe('AZ7b · nombre accesible de las opciones con fórmula', () => {
  it('una opción con $\\frac{a}{b}$ tiene un nombre con el texto plano', () => {
    render(<MultipleChoiceInput question={pregunta} selected={null} submitted={false} onSelect={vi.fn()} />)
    expect(screen.getByRole('radio', { name: 'A. a sobre b' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'B. 1 sobre 6' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'D. raíz de x' })).toBeTruthy()
  })

  it('una opción de texto común no lleva aria-label (el nombre es su contenido)', () => {
    render(<MultipleChoiceInput question={pregunta} selected={null} submitted={false} onSelect={vi.fn()} />)
    expect(document.querySelectorAll('button[data-opcion-cuestionario]')[2].hasAttribute('aria-label')).toBe(false)
  })
})
