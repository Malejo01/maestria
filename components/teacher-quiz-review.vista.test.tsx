// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { VistaDePregunta } from './teacher-quiz-review'
import type { MultipleChoiceQuestion, MultipleResponseQuestion } from '@/lib/types'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span>{content}</span> }))

afterEach(cleanup)

/** LS352 · La vista de la docente marcaba la opción correcta con un fondo verde y una tilde: ahora también lo dice el texto de la fila. */
describe('VistaDePregunta · la correcta dicha con palabras', () => {
  it('opción múltiple: sólo la correcta lleva «(correcta)»', () => {
    const q = { id: 'q', type: 'multiple_choice', topic: 't', topicName: 't', question: '¿2+2?', options: ['3', '4', '5'], correctAnswer: 1, explanation: '' } as MultipleChoiceQuestion
    render(<VistaDePregunta question={q} />)
    const filas = screen.getAllByRole('listitem')
    expect(filas[1].textContent).toContain('(correcta)')
    expect(filas[0].textContent).not.toContain('(correcta)')
    expect(filas[2].textContent).not.toContain('(correcta)')
  })

  it('varias correctas: todas las correctas lo dicen', () => {
    const q = { id: 'q', type: 'multiple_response', topic: 't', topicName: 't', question: '¿Cuáles?', options: ['a', 'b', 'c'], correctAnswers: [0, 2], explanation: '' } as MultipleResponseQuestion
    render(<VistaDePregunta question={q} />)
    const filas = screen.getAllByRole('listitem')
    expect(filas.map((f) => f.textContent?.includes('(correcta)'))).toEqual([true, false, true])
  })
})
