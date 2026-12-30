// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

/** L62 · Al llegar a otra pantalla sin recargar, el script no vuelve a correr: la vista la cuenta el componente. */
vi.mock('next/script', () => ({ default: () => null }))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))

import { guardarConsentimientoEnNavegador } from '@/lib/consentimiento-cookies'
import { PixelDeMeta } from './pixel-de-meta'

const ventana = window as unknown as { fbq?: unknown }
const yaCargado = () => {
  const fbq = vi.fn()
  ventana.fbq = fbq
  return fbq
}
afterEach(() => {
  cleanup()
  delete ventana.fbq
  document.cookie = 'maestria_cookies=; Max-Age=0; Path=/'
  document.cookie = 'maestria_sin_pixel=; Max-Age=0; Path=/'
})

describe('PixelDeMeta con el píxel ya cargado', () => {
  it('cuenta la vista una sola vez, también en modo estricto', () => {
    document.cookie = 'maestria_cookies=si; Path=/'
    const fbq = yaCargado()
    render(<StrictMode><PixelDeMeta pixelId="1234567890" /></StrictMode>)
    expect(fbq.mock.calls).toEqual([['track', 'PageView']])
  })
  it('con verContenido, también ViewContent', () => {
    document.cookie = 'maestria_cookies=si; Path=/'
    const fbq = yaCargado()
    render(<PixelDeMeta pixelId="1234567890" verContenido />)
    expect(fbq.mock.calls).toEqual([['track', 'PageView'], ['track', 'ViewContent']])
  })
  it.each([
    ['la pantalla no lleva píxel (C16: ingreso de alumno)', 'maestria_cookies=si', null],
    ['el proxy marcó a un alumno', 'maestria_sin_pixel=1', '1234567890'],
    ['rechazó las cookies', 'maestria_cookies=no', '1234567890'],
    ['todavía no eligió', 'otra=1', '1234567890'],
  ])('no manda nada si %s', (_, cookie, pixelId) => {
    document.cookie = `${cookie}; Path=/`
    if (cookie.startsWith('maestria_sin_pixel')) document.cookie = 'maestria_cookies=si; Path=/'
    const fbq = yaCargado()
    render(<PixelDeMeta pixelId={pixelId} />)
    expect(fbq).not.toHaveBeenCalled()
  })
  it('sin el píxel cargado no hace nada: la primera vista la cuenta el script', () => {
    const { rerender } = render(<PixelDeMeta pixelId="1234567890" />)
    act(() => guardarConsentimientoEnNavegador('si'))
    // Lo que deja el script al correr.
    const fbq = yaCargado()
    rerender(<PixelDeMeta pixelId="1234567890" />)
    expect(fbq).not.toHaveBeenCalled()
  })
})
