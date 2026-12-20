// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { PreguntasErradas } from './preguntas-erradas'

afterEach(cleanup)

describe('CE7a · PreguntasErradas', () => {
  it('lista cada pregunta con lo que marcó y la correcta, y la cuenta', () => {
    render(
      <PreguntasErradas
        preguntas={[
          { id: 1, consigna: '¿Capital de Francia?', marco: 'A) Roma', correcta: 'B) París', tema: 'Capitales' },
          { id: 2, consigna: '2 + 2', marco: '', correcta: '4', tema: null },
        ]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Lo que erró en esta tarea' })).toBeTruthy()
    expect(screen.getByText('2 preguntas erradas')).toBeTruthy()
    const una = document.querySelector('[data-pregunta-errada="1"]')!
    expect(una.querySelector('[data-marco]')?.textContent).toBe('A) Roma')
    expect(una.querySelector('[data-correcta]')?.textContent).toBe('B) París')
    expect(document.querySelector('[data-pregunta-errada="2"] [data-marco]')?.textContent).toBe('No respondió')
  })

  it('sin preguntas no dibuja nada', () => {
    const { container } = render(<PreguntasErradas preguntas={[]} />)
    expect(container.innerHTML).toBe('')
  })

  it('con una sola, singular', () => {
    render(<PreguntasErradas preguntas={[{ id: 1, consigna: 'q', marco: 'x', correcta: 'y', tema: null }]} />)
    expect(screen.getByText('1 pregunta errada')).toBeTruthy()
  })
})
