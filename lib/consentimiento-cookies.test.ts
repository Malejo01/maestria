import { describe, expect, it } from 'vitest'
import { COOKIE_CONSENTIMIENTO, cookieDeConsentimiento, leerConsentimiento } from './consentimiento-cookies'

describe('consentimiento de cookies (AW3)', () => {
  it('sin cookie o con basura es «sin elegir»', () => {
    expect(leerConsentimiento('')).toBeNull()
    expect(leerConsentimiento(null)).toBeNull()
    expect(leerConsentimiento('otra=si')).toBeNull()
    expect(leerConsentimiento(`${COOKIE_CONSENTIMIENTO}=quizas`)).toBeNull()
  })
  it('lee si y no entre otras cookies', () => {
    expect(leerConsentimiento(`a=1; ${COOKIE_CONSENTIMIENTO}=si; b=2`)).toBe('si')
    expect(leerConsentimiento(`${COOKIE_CONSENTIMIENTO}=no`)).toBe('no')
  })
  it('escribe 180 días, en toda la app', () => {
    const c = cookieDeConsentimiento('si')
    expect(c).toContain(`${COOKIE_CONSENTIMIENTO}=si`)
    expect(c).toContain(`Max-Age=${180 * 86400}`)
    expect(c).toContain('Path=/')
    expect(leerConsentimiento(c.split(';')[0])).toBe('si')
  })
})

describe('LS297 · la cookie de consentimiento lleva Secure en https', () => {
  it('con https: Secure; sin https (desarrollo) no, porque el navegador la descartaría', async () => {
    const { cookieDeConsentimiento, cookieParaBorrar } = await import('./consentimiento-cookies')
    expect(cookieDeConsentimiento('si', true)).toMatch(/; Secure$/)
    expect(cookieDeConsentimiento('si')).not.toMatch(/Secure/)
    expect(cookieParaBorrar(true)).toMatch(/; Secure$/)
    expect(cookieParaBorrar()).not.toMatch(/Secure/)
  })
})
