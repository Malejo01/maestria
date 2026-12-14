// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { TituloEntrada } from './tarjeta-entrada'

afterEach(cleanup)

/** LS339 · En la portada ya hay un h1 (el titular): la tarjeta «Entrá» es un h2. En el resto de las pantallas de entrada es el h1. */
describe('TituloEntrada', () => {
  it('por defecto es el h1 de la pantalla', () => {
    const { container } = render(<TituloEntrada>Entrá</TituloEntrada>)
    expect(container.querySelector('h1')?.textContent).toBe('Entrá')
  })

  it('con nivel 2 es un h2', () => {
    const { container } = render(<TituloEntrada nivel={2}>Entrá</TituloEntrada>)
    expect(container.querySelector('h2')?.textContent).toBe('Entrá')
    expect(container.querySelector('h1')).toBeNull()
  })
})
