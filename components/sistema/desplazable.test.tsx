// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { Desplazable } from './desplazable'

afterEach(cleanup)

/** jsdom no mide: se le dice cuánto mide el contenido y cuánto se ve. */
function conMedidas(contenido: number, visible: number) {
  const original = {
    sw: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth'),
    cw: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth'),
  }
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => contenido })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => visible })
  return () => {
    for (const [clave, d] of [['scrollWidth', original.sw], ['clientWidth', original.cw]] as const) {
      if (d) Object.defineProperty(HTMLElement.prototype, clave, d)
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[clave]
    }
  }
}

describe('LS160 · Desplazable avisa que hay más a la derecha sólo si hay desborde', () => {
  it('con la tabla más ancha que el área, aparece la flecha', () => {
    const restaurar = conMedidas(1031, 322)
    const { container } = render(<Desplazable><table /></Desplazable>)
    expect(container.querySelector('[data-hay-mas]')).not.toBeNull()
    restaurar()
  })

  it('con todo a la vista, no hay flecha', () => {
    const restaurar = conMedidas(322, 322)
    const { container } = render(<Desplazable><table /></Desplazable>)
    expect(container.querySelector('[data-hay-mas]')).toBeNull()
    restaurar()
  })
})
