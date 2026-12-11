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

describe('LS285b · una sola lectura del secreto', () => {
  const RESPALDO = 'maestria-fallback-secret-key-2026'
  it('con la variable presente, las tres lecturas devuelven el mismo valor que antes', async () => {
    const { secretoDelHmac } = await import('./ingreso-email')
    for (const env of [{ AUTH_SECRET: 'a' }, { NEXTAUTH_SECRET: 'n' }, { AUTH_SECRET: 'a', NEXTAUTH_SECRET: 'n' }] as Record<string, string>[]) {
      const esperado = env.AUTH_SECRET ?? env.NEXTAUTH_SECRET
      expect(secretoDelHmac({ ...env, NODE_ENV: 'production' })).toBe(esperado)
      expect(secretoDelServidor({ ...env, NODE_ENV: 'production' })).toBe(esperado)
      expect(secretoDeAuth({ ...env, NODE_ENV: 'production' })).toBe(esperado)
    }
  })
  it('AUTH_SECRET vacío no cuenta como secreto: en las tres se pasa a NEXTAUTH_SECRET', async () => {
    const { secretoDelHmac } = await import('./ingreso-email')
    const env = { AUTH_SECRET: '', NEXTAUTH_SECRET: 'n', NODE_ENV: 'production' }
    expect(secretoDelHmac(env)).toBe('n')
    expect(secretoDelServidor(env)).toBe('n')
    expect(secretoDeAuth(env)).toBe('n')
  })
  it('sin ninguno: en producción las tres cortan (dos lanzan, la de Auth.js devuelve undefined); fuera de producción, el respaldo', async () => {
    const { secretoDelHmac } = await import('./ingreso-email')
    const prod = { AUTH_SECRET: '', NEXTAUTH_SECRET: '', NODE_ENV: 'production' }
    expect(() => secretoDelHmac(prod)).toThrow()
    expect(() => secretoDelServidor(prod)).toThrow()
    expect(secretoDeAuth(prod)).toBeUndefined()
    const dev = { AUTH_SECRET: '', NODE_ENV: 'development' }
    expect(secretoDelHmac(dev)).toBe(RESPALDO)
    expect(secretoDelServidor(dev)).toBe(RESPALDO)
    expect(secretoDeAuth(dev)).toBe(RESPALDO)
  })
})
