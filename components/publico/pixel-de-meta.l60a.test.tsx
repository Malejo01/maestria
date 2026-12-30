// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

vi.mock('next/script', () => ({ default: ({ id, children }: { id: string; children: string }) => <script data-testid={id}>{children}</script> }))
vi.mock('next/link', () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))

import { PixelDeMeta } from './pixel-de-meta'

afterEach(() => {
  cleanup()
  document.cookie = 'maestria_cookies=; Max-Age=0; Path=/'
})

// El script de Meta queda vivo al navegar dentro de la app (p. ej. del ingreso por email a la pantalla del alumno).
describe('L60-1 (C16) · el píxel no sigue a la persona a otras pantallas', () => {
  it('apaga el seguimiento de cambios de URL y la captura automática, antes de iniciar', () => {
    document.cookie = 'maestria_cookies=si; Path=/'
    render(<PixelDeMeta pixelId="1234567890" />)
    const s = screen.getByTestId('pixel-de-meta').textContent ?? ''
    const inicio = s.indexOf("fbq('init'")
    expect(s.indexOf('fbq.disablePushState=true')).toBeGreaterThan(-1)
    expect(s.indexOf('fbq.disablePushState=true')).toBeLessThan(inicio)
    expect(s.indexOf("fbq('set','autoConfig',false,'1234567890')")).toBeGreaterThan(-1)
    expect(s.indexOf("fbq('set','autoConfig',false,'1234567890')")).toBeLessThan(inicio)
  })
})
