// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ResumenDesplegable } from './resumen-desplegable'

afterEach(cleanup)

describe('COM9c · el resumen del plegable se ve como desplegable', () => {
  it('lleva un chevron decorativo que gira al abrir, sin triángulo nativo ni aria-expanded propio', () => {
    render(
      <details className="group">
        <ResumenDesplegable className="x">Prefiero practicar sin diagnóstico</ResumenDesplegable>
        <p>contenido</p>
      </details>,
    )
    const resumen = screen.getByText('Prefiero practicar sin diagnóstico').closest('summary') as HTMLElement
    const chevron = resumen.querySelector('svg') as SVGElement
    expect(chevron.getAttribute('aria-hidden')).toBe('true')
    expect(chevron.getAttribute('class')).toMatch(/group-open:rotate-180/)
    expect(chevron.getAttribute('class')).toMatch(/motion-reduce:transition-none/)
    expect(resumen.className).toMatch(/list-none/)
    expect(resumen.className).toContain('[&::-webkit-details-marker]:hidden')
    expect(resumen.hasAttribute('aria-expanded')).toBe(false)
  })
})
