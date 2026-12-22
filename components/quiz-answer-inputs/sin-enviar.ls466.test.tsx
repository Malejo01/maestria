// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { EssayInput } from './essay-input'
import { ShortAnswerInput } from './short-answer-input'
import type { EssayQuestion, ShortAnswerQuestion } from '@/lib/types'

afterEach(cleanup)

function intentarIrse(): boolean {
  const evento = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

const corta = { type: 'short_answer', question: '¿Cuánto es 2+2?', acceptedAnswers: ['4'], explanation: 'x' } as unknown as ShortAnswerQuestion
const ensayo = { type: 'essay', question: 'Explicá', rubrica: [], explanation: 'x' } as unknown as EssayQuestion

describe('LS466 · texto sin enviar avisa al irse', () => {
  it('respuesta corta: vacía no avisa; con texto avisa; enviada deja de avisar', () => {
    const { rerender } = render(<ShortAnswerInput question={corta} value="" submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
    rerender(<ShortAnswerInput question={corta} value="cuatro" submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(true)
    rerender(<ShortAnswerInput question={corta} value="cuatro" submitted onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
  })

  it('ensayo: con texto avisa; al pasar de pregunta (se desmonta) deja de avisar', () => {
    const { unmount } = render(<EssayInput question={ensayo} value="mi texto" submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(true)
    unmount()
    expect(intentarIrse()).toBe(false)
  })

  it('ensayo: solo espacios no avisa', () => {
    render(<EssayInput question={ensayo} value="   " submitted={false} onChange={() => {}} />)
    expect(intentarIrse()).toBe(false)
  })
})
