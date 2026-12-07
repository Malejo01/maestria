// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { leerConsentimiento } from '@/lib/consentimiento-cookies'
import { CambiarCookies } from './cambiar-cookies'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CambiarCookies (AW3b)', () => {
  it('borra la cookie de consentimiento y recarga', () => {
    document.cookie = 'maestria_cookies=si; Path=/'
    expect(leerConsentimiento(document.cookie)).toBe('si')
    const recargar = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: recargar })
    render(<CambiarCookies />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar mi elección de cookies' }))
    expect(leerConsentimiento(document.cookie)).toBeNull()
    expect(recargar).toHaveBeenCalledTimes(1)
  })
})
