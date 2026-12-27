// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

const { sinMovimiento } = vi.hoisted(() => ({ sinMovimiento: vi.fn() }))
vi.mock('framer-motion', () => ({ useReducedMotion: sinMovimiento }))

import { AnclaASeccion } from './ancla-a-seccion'

afterEach(cleanup)

const montar = () => {
  render(<><AnclaASeccion destino="seccion">Bajar</AnclaASeccion><h2 id="seccion">Sección</h2></>)
  const destino = document.getElementById('seccion') as HTMLElement
  destino.scrollIntoView = vi.fn()
  return { destino, enlace: screen.getByRole('link', { name: 'Bajar' }) }
}

describe('L10-3 · AnclaASeccion', () => {
  it.each([
    [false, 'smooth'],
    [true, 'auto'],
  ])('movimiento reducido %s: desplaza con «%s»', (reducido, behavior) => {
    sinMovimiento.mockReturnValue(reducido)
    const { destino, enlace } = montar()
    expect(fireEvent.click(enlace)).toBe(false)
    expect(destino.scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior })
    expect(destino.getAttribute('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(destino)
  })

  it('con Ctrl o Cmd (otra pestaña) no interviene', () => {
    const { destino, enlace } = montar()
    expect(fireEvent.click(enlace, { ctrlKey: true })).toBe(true)
    expect(fireEvent.click(enlace, { metaKey: true })).toBe(true)
    expect(destino.scrollIntoView).not.toHaveBeenCalled()
  })
})
