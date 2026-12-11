// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/planes' }))

import { NavAdmin } from './nav-admin'
import { ADMIN } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function conMedidas(contenido: number, visible: number) {
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => contenido })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => visible })
}
function sinMedidas() {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollWidth
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth
}

describe('BR11 · las pestañas del panel de admin en el celular', () => {
  it('van dentro de un área que se desplaza y avisa con una flecha cuando hay más a la derecha', () => {
    conMedidas(700, 390)
    const { container } = render(<NavAdmin />)
    const area = container.querySelector('header [data-desplazable]') as HTMLElement
    expect(area.querySelector(`nav[aria-label="${ADMIN.navEtiqueta}"]`)).not.toBeNull()
    const flecha = container.querySelector('header [data-hay-mas]') as HTMLElement
    expect(flecha.getAttribute('aria-hidden')).toBe('true')
    expect(flecha.getAttribute('title')).toBe(ADMIN.hayMasSecciones)
    sinMedidas()
  })

  it('con todas las pestañas a la vista no hay flecha, y la sección actual sigue marcada', () => {
    conMedidas(390, 390)
    const { container } = render(<NavAdmin />)
    expect(container.querySelector('header [data-hay-mas]')).toBeNull()
    expect(container.querySelector('header nav [aria-current="page"]')?.getAttribute('href')).toBe('/admin/planes')
    sinMedidas()
  })

  it('los enlaces siguen siendo enfocables por sí solos: el área no es una región con tabindex', () => {
    const { container } = render(<NavAdmin />)
    expect((container.querySelector('header [data-desplazable]') as HTMLElement).hasAttribute('tabindex')).toBe(false)
  })
})
