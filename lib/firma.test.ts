import { describe, expect, it } from 'vitest'
import { firmar, verificar } from './firma'

describe('firma', () => {
  it('verifica lo que firmó y rechaza cambios', async () => {
    const f = await firmar('hola')
    expect(await verificar('hola', f)).toBe(true)
    expect(await verificar('hola!', f)).toBe(false)
    expect(await verificar('hola', f.slice(0, -1) + (f.endsWith('A') ? 'B' : 'A'))).toBe(false)
    expect(await verificar('hola', undefined)).toBe(false)
  })
})

describe('LS285 · sin AUTH_SECRET en producción no hay firma de respaldo', () => {
  it('con la clave pública del código, quien la lea podría fabricar la cookie de cualquier invitado: se corta', async () => {
    const { vi } = await import('vitest')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('AUTH_SECRET', '')
    vi.stubEnv('NEXTAUTH_SECRET', '')
    // Un token armado con la clave de respaldo publicada en el repositorio.
    const { createHmac } = await import('node:crypto')
    const falsa = createHmac('sha256', 'maestria-fallback-secret-key-2026').update('guest_abc').digest('base64url')
    try {
      await expect(firmar('guest_abc')).rejects.toThrow(/AUTH_SECRET/)
      expect(await verificar('guest_abc', falsa)).toBe(false)
      const { verifyGuestToken } = await import('./guest-session')
      expect(await verifyGuestToken(`guest_abc.${falsa}`)).toBeNull()
    } finally {
      vi.unstubAllEnvs()
    }
  })
})
