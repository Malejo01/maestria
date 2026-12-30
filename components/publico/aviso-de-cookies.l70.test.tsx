// @vitest-environment jsdom
/** L70-3 · La barra del aviso no tapa lo que recibe el foco y «Más información» se puede tocar. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

const m = vi.hoisted(() => ({ consentimiento: 'sin_elegir' }))
vi.mock('@/lib/consentimiento-hook', () => ({ useConsentimiento: () => m.consentimiento }))

import { AvisoDeCookies } from './aviso-de-cookies'
import { COOKIES as T } from '@/lib/textos'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  m.consentimiento = 'sin_elegir'
  document.documentElement.style.scrollPaddingBottom = ''
})

describe('AvisoDeCookies · accesibilidad', () => {
  it('mientras está a la vista reserva su alto al desplazar, y al irse deja lo que había', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(120)
    document.documentElement.style.scrollPaddingBottom = '8px'
    const { rerender } = render(<AvisoDeCookies />)
    expect(document.documentElement.style.scrollPaddingBottom).toBe('120px')
    m.consentimiento = 'si'
    rerender(<AvisoDeCookies />)
    expect(document.documentElement.style.scrollPaddingBottom).toBe('8px')
  })

  it('«Más información» agranda la zona de toque y los botones quedan por encima de ella', () => {
    render(<AvisoDeCookies />)
    const enlace = screen.getByRole('link', { name: T.masInfo })
    // L70-3c: partido en dos renglones, el ::after de un enlace mide 0 de ancho.
    for (const clase of ['whitespace-nowrap', 'relative', 'after:absolute', 'after:inset-x-0', 'after:-inset-y-4']) expect(enlace.className).toContain(clase)
    expect(screen.getByRole('button', { name: T.aceptar }).parentElement!.className).toMatch(/(^| )relative( |$)/)
  })
})
