// @vitest-environment jsdom
/** EQD3.2 (5) · La leyenda muestra la fórmula escrita como fórmula; la descripción del gráfico sigue en texto. */
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GraficoFuncion } from './grafico-funcion'

afterEach(cleanup)

describe('EQD3.2 · la leyenda del gráfico', () => {
  it('dibuja x al cuadrado, no «x^2»', async () => {
    const { container, getByRole } = render(<GraficoFuncion grafico={{ expresiones: ['x^2', '2*x+1'], dominio: [-3, 3] }} />)
    const leyenda = container.querySelector('figcaption')!
    await waitFor(() => expect(leyenda.querySelectorAll('.katex')).toHaveLength(2))
    expect(leyenda.querySelector('.katex-html')!.textContent).not.toContain('^')
    expect(getByRole('img').getAttribute('aria-label')).toContain('y = x^2; y = 2*x+1')
  })
})

describe('ux79-3 · punto hueco', () => {
  it('donde la función no está definida se dibuja sin relleno, y sin rótulo de más', () => {
    const { container } = render(<GraficoFuncion grafico={{ expresiones: ['(x^2-4)/(x-2)'], dominio: [-5, 5], puntos: [{ x: 2, y: 4, etiqueta: 'discontinuidad evitable' }] }} />)
    expect(container.querySelector('circle')!.getAttribute('class')).toContain('fill-superficie-tarjeta')
    expect(container.textContent).not.toContain('discontinuidad')
    expect(container.querySelector('svg')!.getAttribute('aria-label')).not.toContain('discontinuidad')
  })
})

describe('L63 · la letra de los ejes según el ancho', () => {
  it('angosto, la letra crece y el margen izquierdo con ella', async () => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private avisar: (e: { contentRect: { width: number } }[]) => void) {}
      observe() { this.avisar([{ contentRect: { width: 256 } }]) }
      disconnect() {}
    })
    const { container } = render(<GraficoFuncion grafico={{ expresiones: ['-x^2*30'], dominio: [-4, 4] }} />)
    const ejes = container.querySelector('g[aria-hidden="true"]')!
    await waitFor(() => expect(ejes.getAttribute('font-size')).toBe('15'))
    const rotuloY = [...ejes.querySelectorAll('text')].find((t) => t.getAttribute('text-anchor') === 'end')!
    expect(Number(rotuloY.getAttribute('x'))).toBeGreaterThanOrEqual(4 * 0.6 * 15)
    vi.unstubAllGlobals()
  })
})
