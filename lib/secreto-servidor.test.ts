import { afterEach, describe, expect, it, vi } from 'vitest'
import { secretoDeAuth, secretoDelServidor } from './secreto-servidor'

afterEach(() => vi.unstubAllEnvs())

describe('LS285 · secretoDeAuth (el de Auth.js)', () => {
  it('en producción sin variable: undefined (Auth.js corta el pedido), nunca la clave del repositorio', () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('AUTH_SECRET', '')
    vi.stubEnv('NEXTAUTH_SECRET', '')
    expect(secretoDeAuth()).toBeUndefined()
    expect(() => secretoDelServidor()).toThrow(/AUTH_SECRET/)
  })
  it('con variable, la usa; fuera de producción, el respaldo de desarrollo', () => {
    vi.stubEnv('AUTH_SECRET', 'uno')
    expect(secretoDeAuth()).toBe('uno')
    vi.stubEnv('AUTH_SECRET', '')
    vi.stubEnv('NEXTAUTH_SECRET', '')
    vi.stubEnv('NODE_ENV', 'development')
    expect(secretoDeAuth()).toBeTruthy()
  })
})
