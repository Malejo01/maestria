// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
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

  it('COM9d: el indicio tiene un borde que corta lo que queda debajo, y no tapa el contorno de foco de las pestañas', () => {
    const restaurar = conMedidas(1031, 322)
    const { container } = render(<Desplazable><a href="/x">Instituciones</a></Desplazable>)
    const indicio = container.querySelector('[data-hay-mas]') as HTMLElement
    expect(indicio.className).toContain('border-l')
    expect(indicio.className).toContain('border-borde')
    expect(indicio.className).toContain('pointer-events-none')
    expect(indicio.className).not.toMatch(/gradient|mask/)
    // Lo enfocado se desplaza hasta quedar libre del indicio (scroll-padding del ancho del indicio).
    expect((container.querySelector('[data-desplazable]') as HTMLElement).className).toContain('scroll-pr-8')
    restaurar()
  })

  it('con todo a la vista, no hay flecha', () => {
    const restaurar = conMedidas(322, 322)
    const { container } = render(<Desplazable><table /></Desplazable>)
    expect(container.querySelector('[data-hay-mas]')).toBeNull()
    restaurar()
  })
})

describe('CW5 · al enfocar algo dentro, la tira lo muestra entero', () => {
  function montar(reducido: boolean) {
    const scroll = vi.fn()
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: scroll })
    window.matchMedia = ((q: string) => ({ matches: reducido && q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
    const { getByText } = render(<Desplazable><a href="#a">Uno</a><a href="#b">Dos</a></Desplazable>)
    fireEvent.focus(getByText('Dos'))
    return scroll
  }
  it('pide scrollIntoView nearest, suave', () => {
    expect(montar(false)).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  })
  it('con movimiento reducido, sin suavizado', () => {
    expect(montar(true)).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'auto' })
  })
})
