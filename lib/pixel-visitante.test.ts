import { afterEach, describe, expect, it, vi } from 'vitest'

const { viewer, galletas } = vi.hoisted(() => ({ viewer: { valor: null as unknown, lanza: false }, galletas: { origen: undefined as string | undefined } }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => {
    if (viewer.lanza) throw new Error('sin sesión legible')
    return viewer.valor
  },
}))
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (n: string) => (n === 'maestria_origen' && galletas.origen ? { value: galletas.origen } : undefined) }),
}))

import { pixelParaPagina } from './pixel-visitante'

afterEach(() => {
  vi.unstubAllEnvs()
  galletas.origen = undefined
  viewer.lanza = false
})

describe('pixelParaPagina (AW3 + BU1)', () => {
  it('sin variable, nada', async () => {
    vi.stubEnv('META_PIXEL_ID', '')
    viewer.valor = null
    expect(await pixelParaPagina('sign-in', { origen: 'profes' })).toBeUndefined()
  })

  it('sin sesión y con el origen del embudo devuelve el id', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    viewer.valor = null
    expect(await pixelParaPagina('sign-in', { origen: 'profes' })).toBe('1234567890')
    expect(await pixelParaPagina('precios', { para: 'profes' })).toBe('1234567890')
  })

  it('sin sesión pero sin origen del embudo, nada (ni /sign-in ni /precios)', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    viewer.valor = null
    expect(await pixelParaPagina('sign-in', {})).toBeUndefined()
    expect(await pixelParaPagina('precios', undefined)).toBeUndefined()
  })

  it('la cookie de origen del anuncio alcanza', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    viewer.valor = null
    galletas.origen = 'meta|AD-PRUEBA|2026-12-20'
    expect(await pixelParaPagina('sign-in', {})).toBe('1234567890')
    expect(await pixelParaPagina('precios', {})).toBe('1234567890')
  })

  it('un alumno o un invitado nunca, ni con el origen del anuncio', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    galletas.origen = 'meta|AD-PRUEBA|2026-12-20'
    for (const v of [
      { id: 'u', isGuest: true, role: 'ALUMNO' },
      { id: 'u', role: 'ALUMNO' },
      { id: 'u', role: null },
    ]) {
      viewer.valor = v
      expect(await pixelParaPagina('precios', { para: 'profes' })).toBeUndefined()
      expect(await pixelParaPagina('sign-in', { origen: 'profes' })).toBeUndefined()
    }
  })

  it('un docente ve /precios con el origen del embudo, pero no /sign-in', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    viewer.valor = { id: 'd', role: 'DOCENTE' }
    expect(await pixelParaPagina('precios', { para: 'profes' })).toBe('1234567890')
    expect(await pixelParaPagina('sign-in', { origen: 'profes' })).toBeUndefined()
  })

  it('si no se puede saber quién mira, nada', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    viewer.lanza = true
    expect(await pixelParaPagina('precios', { para: 'profes' })).toBeUndefined()
  })
})
