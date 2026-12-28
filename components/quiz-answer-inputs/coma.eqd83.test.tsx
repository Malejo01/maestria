// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span data-dibujado="">{content}</span> }))

import { GapsInput } from './gaps-input'
import { MatchingInput } from './matching-input'
import { MultipleChoiceInput } from './multiple-choice-input'
import { partesDeRespuestaGuardada } from '@/components/alumno/progreso/texto-de-respuesta'
import { TIPOS_MOODLE_TEXTOS as T } from '@/lib/textos'
import type { AttemptAnswer, GapsQuestion, MatchingQuestion, MultipleChoiceQuestion } from '@/lib/types'

/** EQD8.3 · La coma decimal, igual en todos lados; lo que se manda no cambia. Y un hueco con fórmula se nombra por su contenido. */
const base = { id: 'q1', topic: 't', topicName: 'F', question: 'x', explanation: '' }
afterEach(cleanup)

describe('coma decimal en listas y fichas', () => {
  it('unir: se lee con coma y se manda como está', () => {
    const q = { ...base, type: 'matching', pairs: [{ left: 'a', right: '3.5 m' }, { left: 'b', right: 'range(0.5)' }], distractors: [] } as unknown as MatchingQuestion
    const onChange = vi.fn()
    render(<MatchingInput question={q} selected={[null, null]} submitted={false} onChange={onChange} />)
    const lista = screen.getByRole('combobox', { name: T.emparejamiento.pareja('a') }) as HTMLSelectElement
    expect([...lista.options].map((o) => o.textContent)).toEqual(expect.arrayContaining(['3,5 m', 'range(0.5)']))
    fireEvent.change(lista, { target: { value: '3.5 m' } })
    expect(onChange).toHaveBeenCalledWith(['3.5 m', null])
  })
  it('fichas y hueco lleno: lo visible es el nombre', () => {
    const q = { ...base, type: 'ddwtos', text: 'Van [[1]] y [[2]].', choices: ['3.5 m', '2.5 m'] } as unknown as GapsQuestion
    render(<GapsInput question={q} elegidas={[0, null]} submitted={false} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: '2,5 m' }).textContent).toBe('2,5 m')
    expect(screen.getByRole('button', { name: T.huecos.huecoCon(1, '3,5 m') }).textContent).toBe('3,5 m')
  })
  it('opción múltiple ya respondida', () => {
    const q = { ...base, type: 'multiple_choice', options: ['3.5 m', '2 m'], correctAnswer: 0 } as unknown as MultipleChoiceQuestion
    render(<MultipleChoiceInput question={q} selected={0} submitted onSelect={() => {}} />)
    expect(screen.getByRole('radio', { name: /3,5 m/ })).toBeTruthy()
  })
})

describe('hueco lleno con fórmula', () => {
  it('sin `aria-label`: el nombre sale del contenido', () => {
    const q = { ...base, type: 'ddwtos', text: 'Van [[1]].', choices: ['$\\frac{1}{2}$', '$\\frac{1}{8}$'] } as unknown as GapsQuestion
    render(<GapsInput question={q} elegidas={[0]} submitted={false} onChange={() => {}} />)
    const hueco = screen.getByRole('button', { name: T.huecos.huecoCon(1, '1/2') })
    expect(hueco.hasAttribute('aria-label')).toBe(false)
    expect(hueco.querySelector('[data-dibujado]')!.closest('[aria-hidden="true"]')).not.toBeNull()
  })
})

describe('lo elegido con la tarea todavía abierta', () => {
  it('usa las piezas del servidor solo si dan el mismo texto', () => {
    const fila = (partesElegidas: string[]) => ({ question_type: 'matching', answer_payload: { selectedText: 'Jugo → $500', partesElegidas } }) as unknown as AttemptAnswer
    expect(partesDeRespuestaGuardada(fila(['Jugo', ' → ', '$500']), 'selected')).toEqual(['Jugo', ' → ', '$500'])
    expect(partesDeRespuestaGuardada(fila(['otra']), 'selected')).toEqual(['Jugo → $500'])
  })
})
