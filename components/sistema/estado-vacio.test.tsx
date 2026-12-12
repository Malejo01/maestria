// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { EstadoVacio } from './estado-vacio'

afterEach(cleanup)

/** LS339 · El nivel del título del estado vacío: h2 por defecto, h1 cuando es lo único que dice la pantalla, h3 o párrafo adentro de una sección. */
describe('EstadoVacio · nivel del título', () => {
  it('por defecto es un h2', () => {
    const { container } = render(<EstadoVacio titulo="Nada todavía" />)
    expect(container.querySelector('h2')?.textContent).toBe('Nada todavía')
  })

  it('con nivel h1 es el h1 de la pantalla', () => {
    const { container } = render(<EstadoVacio titulo="Ese link ya no sirve" nivel="h1" />)
    expect(container.querySelector('h1')?.textContent).toBe('Ese link ya no sirve')
    expect(container.querySelector('h2')).toBeNull()
  })

  it('con nivel p no dibuja ningún título', () => {
    const { container } = render(<EstadoVacio titulo="Nada" nivel="p" />)
    expect(container.querySelector('h1, h2, h3')).toBeNull()
  })
})
