// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { ChipTema } from './chip-tema'

afterEach(cleanup)

describe('ChipTema · el texto para lectores de pantalla (K7)', () => {
  it('por defecto anuncia el estado del tema, como en la planilla', () => {
    const { container } = render(<ChipTema tema="Fracciones" estado="dominado" />)
    expect(container.textContent).toBe('Fracciones: Dominado')
  })

  it('el anuncio es una prop', () => {
    const { container } = render(<ChipTema tema="Fracciones" estado="flojo" anuncio="Le cuesta" />)
    expect(container.textContent).toBe('Fracciones: Le cuesta')
  })

  it('con anuncio={null} anuncia sólo lo que muestra', () => {
    const { container } = render(<ChipTema tema="Acertó" estado="dominado" anuncio={null} />)
    expect(container.textContent).toBe('Acertó')
    expect(container.querySelector('.sr-only')).toBeNull()
  })
})

describe('ChipTema · el título al pasar el mouse (EQB16.4)', () => {
  const tituloSobreElTexto = (container: HTMLElement, texto: string) =>
    Array.from(container.querySelectorAll('span')).filter((s) => s.textContent === texto).at(-1)!.closest('[title]')!.getAttribute('title')

  it('con título, sale completo también sobre el texto del chip', () => {
    const { container } = render(<ChipTema tema="Flojo: El cue…" titulo="Flojo: El cuento" estado="flojo" anuncio={null} />)
    expect(tituloSobreElTexto(container, 'Flojo: El cue…')).toBe('Flojo: El cuento')
  })

  it('sin título, sale el texto del chip (por si queda cortado)', () => {
    const { container } = render(<ChipTema tema="Fracciones" estado="dominado" />)
    expect(tituloSobreElTexto(container, 'Fracciones')).toBe('Fracciones')
  })
})
