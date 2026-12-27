// @vitest-environment jsdom
/** EQD3.2 (5) · La leyenda muestra la fórmula escrita como fórmula; la descripción del gráfico sigue en texto. */
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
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
