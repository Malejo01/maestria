// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { ResumenDesplegable } from './resumen-desplegable'

afterEach(cleanup)

describe('COM9c · el resumen del plegable se ve como desplegable', () => {
  it('lleva un chevron decorativo y aria-expanded según el plegable', async () => {
    const { container } = render(
      <details>
        <ResumenDesplegable className="x">Prefiero practicar sin diagnóstico</ResumenDesplegable>
        <p>contenido</p>
      </details>,
    )
    const resumen = screen.getByText('Prefiero practicar sin diagnóstico').closest('summary') as HTMLElement
    expect(resumen.getAttribute('aria-expanded')).toBe('false')
    expect(container.querySelector('summary svg')?.getAttribute('aria-hidden')).toBe('true')
    const detalles = container.querySelector('details') as HTMLDetailsElement
    act(() => detalles.setAttribute('open', ''))
    await waitFor(() => expect(resumen.getAttribute('aria-expanded')).toBe('true'))
    act(() => detalles.removeAttribute('open'))
    await waitFor(() => expect(resumen.getAttribute('aria-expanded')).toBe('false'))
  })

  it('si el plegable ya viene abierto, arranca expandido', async () => {
    render(
      <details open>
        <ResumenDesplegable>Hola</ResumenDesplegable>
      </details>,
    )
    await waitFor(() => expect(screen.getByText('Hola').closest('summary')?.getAttribute('aria-expanded')).toBe('true'))
  })
})
