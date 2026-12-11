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

  it('la pestaña de la sección actual se lleva a la vista al montar (sin tocar la página ni animar)', () => {
    const alVer = vi.fn()
    HTMLElement.prototype.scrollIntoView = alVer
    const { container } = render(<NavAdmin />)
    expect(alVer).toHaveBeenCalledTimes(1)
    expect(alVer).toHaveBeenCalledWith({ inline: 'nearest', block: 'nearest', behavior: 'instant' })
    const enlace = alVer.mock.contexts[0] as HTMLElement
    expect(enlace.getAttribute('aria-current')).toBe('page')
    expect(container.querySelector('header nav')?.contains(enlace)).toBe(true)
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollIntoView
  })
})

describe('LS215 · el enlace del logo', () => {
  it('su nombre accesible empieza con el texto que se ve (WCAG 2.5.3), en el celular y en la barra lateral', () => {
    const { container } = render(<NavAdmin />)
    const enlaces = [...container.querySelectorAll('a[href="/admin"]')].filter((a) => a.getAttribute('aria-label') === ADMIN.logoEtiqueta)
    expect(enlaces).toHaveLength(2)
    for (const enlace of enlaces) {
      const visible = (enlace.textContent ?? '').trim()
      expect(visible).toBe('MaestrIA')
      expect(enlace.getAttribute('aria-label')).toBe(ADMIN.logoEtiqueta)
      expect((enlace.getAttribute('aria-label') ?? '').startsWith(visible)).toBe(true)
    }
  })
})
