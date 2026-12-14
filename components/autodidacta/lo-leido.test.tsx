// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LoLeido } from './lo-leido'

afterEach(cleanup)

describe('BI7e · LoLeido', () => {
  it('muestra el rótulo, la ayuda y las unidades con sus temas', () => {
    const { container } = render(
      <LoLeido unidades={[{ name: 'Unidad 1', topics: [{ name: 'Fracciones' }, { name: 'Decimales' }] }, { name: 'Unidad 2', topics: [{ name: 'Geometría' }] }]} />,
    )
    expect(screen.getByText('Ver lo que leímos')).toBeTruthy()
    expect(screen.getByText('Revisá que estén todas tus unidades antes de seguir.')).toBeTruthy()
    expect(screen.getByText('Unidad 2')).toBeTruthy()
    expect(screen.getByText('Fracciones')).toBeTruthy()
    expect(container.querySelector('details')?.hasAttribute('open')).toBe(false)
    expect(container.querySelector('summary svg')?.getAttribute('aria-hidden')).toBe('true')
  })
})
