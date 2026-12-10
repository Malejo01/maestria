// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'

// LS78: si KaTeX no se puede traer (sin conexión, un chunk que no llegó), el lugar de la fórmula no puede quedar
// `aria-busy="true"` para siempre ni la fórmula invisible: se ve la fuente y nada queda ocupado.
vi.mock('katex', () => {
  throw new Error('chunk no disponible')
})

afterEach(cleanup)

describe('LaTeXRenderer · LS78 · KaTeX que no llega', () => {
  it('no deja nada ocupado y muestra la fórmula como texto', async () => {
    const { LaTeXRenderer } = await import('./latex-renderer')
    const { container } = render(<LaTeXRenderer content="Calculá $x^2 + 1$ y seguí." />)
    await waitFor(() => expect(container.querySelector('[aria-busy="true"]')).toBeNull())
    expect(screen.getByText(/x\^2 \+ 1/)).toBeTruthy()
    expect((container.textContent ?? '')).toContain('Calculá')
  })
})
