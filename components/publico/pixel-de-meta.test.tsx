// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'

vi.mock('next/script', () => ({
  default: ({ id, children }: { id: string; children: string }) => <script data-testid={id}>{children}</script>,
}))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))

import { guardarConsentimientoEnNavegador } from '@/lib/consentimiento-cookies'
import { act } from '@testing-library/react'
import { PixelDeMeta, pixelIdValido } from './pixel-de-meta'

afterEach(() => {
  cleanup()
  document.cookie = 'maestria_cookies=; Max-Age=0; Path=/'
  document.cookie = 'maestria_sin_pixel=; Max-Age=0; Path=/'
})

describe('PixelDeMeta (AW3)', () => {
  it('sin pixelId no muestra aviso ni carga nada', () => {
    const { container } = render(<PixelDeMeta pixelId="" />)
    expect(container.innerHTML).toBe('')
  })
  it('BU1 · con la marca del proxy (alumno o invitado) no hay aviso ni píxel, ni aceptando', () => {
    document.cookie = 'maestria_sin_pixel=1; Path=/'
    document.cookie = 'maestria_cookies=si; Path=/'
    const { container } = render(<PixelDeMeta pixelId="1234567890" />)
    expect(container.innerHTML).toBe('')
    expect(screen.queryByTestId('pixel-de-meta')).toBeNull()
  })
  it('rechaza ids que no son dígitos', () => {
    expect(pixelIdValido("1');alert(1)//")).toBe(false)
    expect(pixelIdValido('1234567890')).toBe(true)
  })
  it('con id y sin elección: aviso, sin script', () => {
    render(<PixelDeMeta pixelId="1234567890" />)
    expect(screen.getByRole('button', { name: 'Aceptar' })).toBeTruthy()
    expect(screen.queryByTestId('pixel-de-meta')).toBeNull()
  })
  it('aceptar carga el píxel con PageView; rechazar no', () => {
    const { unmount } = render(<PixelDeMeta pixelId="1234567890" verContenido />)
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
    const s = screen.getByTestId('pixel-de-meta').textContent ?? ''
    expect(s).toContain("fbq('init','1234567890')")
    expect(s).toContain("'PageView'")
    expect(s).toContain("'ViewContent'")
    unmount()
    document.cookie = 'maestria_cookies=no; Path=/'
    render(<PixelDeMeta pixelId="1234567890" />)
    expect(screen.queryByTestId('pixel-de-meta')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Aceptar' })).toBeNull()
  })

  it('aceptar y después rechazar: el script ya no está', () => {
    render(<PixelDeMeta pixelId="1234567890" />)
    fireEvent.click(screen.getByRole('button', { name: 'Aceptar' }))
    expect(screen.getByTestId('pixel-de-meta')).toBeTruthy()
    act(() => guardarConsentimientoEnNavegador('no'))
    expect(screen.queryByTestId('pixel-de-meta')).toBeNull()
  })
})
