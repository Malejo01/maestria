// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { Anuncio } from './anuncio'

afterEach(cleanup)

describe('LS118 · Anuncio', () => {
  it('la región existe antes del mensaje y el texto entra en el mismo nodo', () => {
    const { rerender } = render(<Anuncio texto={null} />)
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    rerender(<Anuncio texto="Listo" />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region.textContent).toBe('Listo')
    rerender(<Anuncio texto={false} />)
    expect(region.textContent).toBe('')
  })

  it('va fuera de la vista y sin estilos propios de lugar', () => {
    render(<Anuncio texto="x" />)
    expect(screen.getByRole('status').className).toBe('sr-only')
  })
})
