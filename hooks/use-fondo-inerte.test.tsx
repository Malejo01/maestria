// @vitest-environment jsdom
import { useRef } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { useFondoInerte } from './use-fondo-inerte'

afterEach(cleanup)

function Pagina({ capaAbierta }: { capaAbierta: boolean }) {
  const capa = useRef<HTMLDivElement>(null)
  useFondoInerte(capa, capaAbierta)
  return (
    <main>
      <nav data-testid="barra">barra</nav>
      <section>
        <p data-testid="contenido">contenido</p>
        <div ref={capa} data-testid="capa">
          capa
        </div>
      </section>
    </main>
  )
}

describe('useFondoInerte · LS400', () => {
  it('deja inerte todo lo que rodea a la capa, y la capa y su camino no', () => {
    const { getByTestId } = render(<Pagina capaAbierta />)
    expect(getByTestId('barra').hasAttribute('inert')).toBe(true)
    expect(getByTestId('contenido').hasAttribute('inert')).toBe(true)
    expect(getByTestId('capa').hasAttribute('inert')).toBe(false)
    expect(getByTestId('capa').parentElement?.hasAttribute('inert')).toBe(false)
  })

  it('al cerrarse saca lo que puso, pero no lo que ya era inerte', () => {
    const { getByTestId, rerender } = render(<Pagina capaAbierta={false} />)
    getByTestId('barra').setAttribute('inert', '')
    rerender(<Pagina capaAbierta />)
    expect(getByTestId('contenido').hasAttribute('inert')).toBe(true)
    rerender(<Pagina capaAbierta={false} />)
    expect(getByTestId('contenido').hasAttribute('inert')).toBe(false)
    expect(getByTestId('barra').hasAttribute('inert')).toBe(true)
  })

  it('cerrada, no toca nada', () => {
    const { getByTestId } = render(<Pagina capaAbierta={false} />)
    expect(getByTestId('contenido').hasAttribute('inert')).toBe(false)
  })
})
