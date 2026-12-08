// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { AnswerRecap, answerRecapLine } from '@/components/answer-recap'
import type { Answer } from '@/lib/types'

afterEach(cleanup)

const numerica = (extra: Record<string, unknown>) =>
  ({ type: 'numeric', questionId: 'q', questionText: '¿Cuánto mide la base?', isCorrect: false, correctAnswer: 6, tolerance: 0, selectedValue: 7777, ...extra }) as unknown as Answer

describe('LS12 · «Tu respuesta» muestra lo que se escribió en una numérica', () => {
  it.each([['con texto', { selectedText: '7777' }], ['sin texto', {}]])('7777 se ve 7777 (%s)', (_n, extra) => {
    const a = numerica(extra)
    expect(answerRecapLine(a, 'selected')).toMatch(/7\.?777/)
    const { container } = render(<AnswerRecap answer={a} />)
    expect(container.textContent).toMatch(/7\.?777/)
  })

  it('el formato exacto es «7.777»', () => {
    expect(answerRecapLine(numerica({ selectedText: '7777' }), 'selected')).toBe('7.777')
    expect(answerRecapLine(numerica({}), 'selected')).toBe('7.777')
  })
})
