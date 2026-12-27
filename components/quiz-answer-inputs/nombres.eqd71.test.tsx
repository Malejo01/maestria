// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span data-dibujado="">{content}</span> }))

import { GapsInput } from './gaps-input'
import { OrderingInput } from './ordering-input'
import { MultipleResponseInput } from './multiple-response-input'
import { MultipleChoiceInput } from './multiple-choice-input'
import { TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'
import type { GapsQuestion, MultipleChoiceQuestion, MultipleResponseQuestion, OrderingQuestion } from '@/lib/types'

/** EQD7.1 (QA) · Un control cuyo contenido es una fórmula: nombre en texto, y el dibujo fuera de la accesibilidad. */
const base = { id: 'q1', topic: 't', topicName: 'F', question: 'x', explanation: '' }
const medio = '$\\frac{1}{2}$'
const octavo = '$\\frac{1}{8}$'
afterEach(cleanup)
const todoOculto = () => {
  for (const d of document.querySelectorAll('button [data-dibujado]')) if (d.textContent?.includes('$')) expect(d.closest('[aria-hidden="true"]')).not.toBeNull()
  expect(document.querySelectorAll('button [data-dibujado]').length).toBeGreaterThan(0)
}

describe('nombres de los controles con fórmulas', () => {
  it('arrastrar: banco y hueco lleno', () => {
    const q = { ...base, type: 'ddwtos', text: 'Van [[1]] y [[2]].', choices: [medio, octavo] } as unknown as GapsQuestion
    render(<GapsInput question={q} elegidas={[0, null]} submitted={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: '1/8' })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.huecos.huecoCon(1, '1/2') })).toBeTruthy()
    todoOculto()
  })
  it('ordenar: subir y bajar', () => {
    const q = { ...base, type: 'ordering', items: [medio, octavo] } as OrderingQuestion
    render(<OrderingInput question={q} orden={[0, 1]} submitted={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: T.ordenamiento.bajar('1/2') })).toBeTruthy()
    expect(screen.getByRole('button', { name: T.ordenamiento.subir('1/8') })).toBeTruthy()
  })
  it('varias correctas', () => {
    const q = { ...base, type: 'multiple_response', options: [medio, octavo, 'tres'], correctAnswers: [0, 1] } as unknown as MultipleResponseQuestion
    render(<MultipleResponseInput question={q} selected={[0]} submitted={false} onChange={() => {}} />)
    expect(screen.getByRole('checkbox', { name: '1/2' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'tres' })).toBeTruthy()
    todoOculto()
  })
  it('opción múltiple', () => {
    const q = { ...base, type: 'multiple_choice', options: [medio, octavo], correctAnswer: 0 } as unknown as MultipleChoiceQuestion
    render(<MultipleChoiceInput question={q} selected={null} submitted={false} onSelect={() => {}} />)
    todoOculto()
  })
})

/** EQD7.1 (revisión 3) · Una palabra sin fórmula no pasa por la coma decimal, y lo visible es el nombre. */
describe('palabras sin fórmula', () => {
  it('se ven y se dicen como están escritas', () => {
    const q = { ...base, type: 'ddwtos', text: 'Van [[1]] y [[2]].', choices: ['Python 3.12', 'range(0.5)'] } as unknown as GapsQuestion
    render(<GapsInput question={q} elegidas={[0, null]} submitted={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'range(0.5)' }).textContent).toBe('range(0.5)')
    expect(screen.getByRole('button', { name: T.huecos.huecoCon(1, 'Python 3.12') }).textContent).toBe('Python 3.12')
  })
  it('«$100$» en opción múltiple se dice sin los «$»', () => {
    const q = { ...base, type: 'multiple_choice', options: ['$100$', '$ x+1 $'], correctAnswer: 0 } as unknown as MultipleChoiceQuestion
    render(<MultipleChoiceInput question={q} selected={null} submitted={false} onSelect={() => {}} />)
    expect(screen.getByRole('radio', { name: 'A. 100' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'B. x+1' })).toBeTruthy()
    todoOculto()
  })
})
