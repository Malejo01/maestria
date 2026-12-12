// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { TrueFalseInput } from './true-false-input'
import type { TrueFalseQuestion } from '@/lib/types'

afterEach(cleanup)

const pregunta = { id: 'q', type: 'true_false', question: '2 + 2 = 4', correctAnswer: true } as unknown as TrueFalseQuestion

/** LS348 · Con la respuesta enviada, la tilde y la cruz no son lo único que dice cuál era la correcta: el nombre de la opción también. */
describe('TrueFalseInput · corrección dicha con palabras', () => {
  it('antes de enviar los nombres son «Verdadero» y «Falso»', () => {
    render(<TrueFalseInput question={pregunta} selected={null} submitted={false} onSelect={() => {}} />)
    expect(screen.getByRole('radio', { name: 'Verdadero' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Falso' })).toBeTruthy()
  })

  it('enviada una respuesta equivocada: la correcta se dice «correcta» y la tuya «incorrecta»', () => {
    render(<TrueFalseInput question={pregunta} selected={false} submitted onSelect={() => {}} />)
    expect(screen.getByRole('radio', { name: 'Verdadero (correcta)' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Falso (tu respuesta, incorrecta)' })).toBeTruthy()
  })
})
