// @vitest-environment jsdom
import { StrictMode } from 'react'
import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

let ruta = '/uno'
vi.mock('next/navigation', () => ({
  usePathname: () => ruta,
  useSearchParams: () => new URLSearchParams(''),
}))

import { FocoAlNavegar } from './foco-al-navegar'

beforeEach(() => {
  ruta = '/uno'
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(0); return 1 })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => vi.unstubAllGlobals())

describe('LS403 · FocoAlNavegar', () => {
  it('al cambiar de ruta con el foco perdido, lo lleva al contenido', () => {
    document.body.innerHTML = '<main id="contenido" tabindex="-1"></main>'
    const { rerender } = render(<FocoAlNavegar />)
    expect(document.activeElement).toBe(document.body)
    ruta = '/dos'
    rerender(<FocoAlNavegar />)
    expect(document.activeElement?.id).toBe('contenido')
  })

  it('en la primera carga no mueve el foco', () => {
    document.body.innerHTML = '<main id="contenido" tabindex="-1"></main>'
    render(<FocoAlNavegar />)
    expect(document.activeElement).toBe(document.body)
  })

  it('LS505 · en la primera carga con StrictMode (efectos dobles en desarrollo) tampoco mueve el foco', () => {
    document.body.innerHTML = '<a href="/x">barra</a><main id="contenido" tabindex="-1"></main>'
    render(
      <StrictMode>
        <FocoAlNavegar />
      </StrictMode>,
    )
    expect(document.activeElement).toBe(document.body)
  })

  it('si el foco sigue en un enlace que existe, no lo toca', () => {
    document.body.innerHTML = '<a id="a" href="/x">x</a><main id="contenido" tabindex="-1"></main>'
    const { rerender } = render(<FocoAlNavegar />)
    document.getElementById('a')!.focus()
    ruta = '/dos'
    rerender(<FocoAlNavegar />)
    expect(document.activeElement?.id).toBe('a')
  })
})
