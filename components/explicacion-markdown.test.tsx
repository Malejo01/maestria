// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { ExplicacionMarkdown } from './explicacion-markdown'

afterEach(cleanup)

/**
 * Lo que ve el alumno. El parser tiene sus tests aparte; acá se fija que el
 * árbol llegue al DOM como elementos de verdad y que KaTeX siga dibujando las
 * fórmulas.
 */
describe('ExplicacionMarkdown', () => {
  const explicacion = [
    '## 1. ¿Por qué elegiste esta opción?',
    'Es **muy común** confundirse acá.',
    '',
    '- Primero restá.',
    '- Después dividí.',
    '',
    'La cuenta es $\\frac{6}{2} = 3$ y usás `Math.sqrt`.',
  ].join('\n')

  it('encabezado, negrita, lista, código y fórmula llegan formateados', async () => {
    const { container } = render(<ExplicacionMarkdown content={explicacion} />)

    expect(container.querySelector('h3')?.textContent).toBe('1. ¿Por qué elegiste esta opción?')
    expect(container.querySelector('strong')?.textContent).toBe('muy común')
    expect(container.querySelectorAll('ul > li')).toHaveLength(2)
    expect(container.querySelector('code')?.textContent).toBe('Math.sqrt')
    // O18: KaTeX se carga cuando hace falta, así que la fórmula aparece un instante después.
    await waitFor(() => expect(container.querySelector('.katex')).not.toBeNull())
  })

  it('no queda ningún ## ni ** a la vista', () => {
    const { container } = render(<ExplicacionMarkdown content={explicacion} />)
    expect(container.textContent).not.toMatch(/##|\*\*/)
  })

  it('"$texto entre signos de pesos$" sigue sin dibujarse como fórmula', () => {
    // Regla que ya tenía LaTeXRenderer: tres palabras o más no son matemática.
    const { container } = render(<ExplicacionMarkdown content="Dijo $esto no es una formula$ y siguió." />)
    expect(container.querySelector('.katex')).toBeNull()
    expect(container.textContent).toContain('esto no es una formula')
  })
})

/** LS339 · Los encabezados de la guía y de las novedades cuelgan del h1 de la página: salen como h2 y h3, no como h3 y h4. */
describe('ExplicacionMarkdown · nivelBase', () => {
  const texto = ['## Primero', '', '### Detalle'].join('\n')

  it('por defecto el encabezado más alto es un h3 (vive bajo un título de la pantalla)', () => {
    const { container } = render(<ExplicacionMarkdown content={texto} />)
    expect(container.querySelector('h3')?.textContent).toBe('Primero')
    expect(container.querySelector('h4')?.textContent).toBe('Detalle')
    expect(container.querySelector('h2')).toBeNull()
  })

  it('con nivelBase 2 sale un h2 y, debajo, un h3', () => {
    const { container } = render(<ExplicacionMarkdown content={texto} nivelBase={2} />)
    expect(container.querySelector('h2')?.textContent).toBe('Primero')
    expect(container.querySelector('h3')?.textContent).toBe('Detalle')
    expect(container.querySelector('h4')).toBeNull()
  })
})
