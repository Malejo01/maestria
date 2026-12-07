import { afterEach, describe, expect, it, vi } from 'vitest'

const { viewer } = vi.hoisted(() => ({ viewer: { valor: null as unknown } }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.valor }))

import { pixelParaVisitante } from './pixel-visitante'

afterEach(() => vi.unstubAllEnvs())

describe('pixelParaVisitante (AW3)', () => {
  it('sin variable, nada', async () => {
    vi.stubEnv('META_PIXEL_ID', '')
    viewer.valor = null
    expect(await pixelParaVisitante()).toBeUndefined()
  })
  it('sin sesión devuelve el id; con sesión (docente, alumno o invitado) no', async () => {
    vi.stubEnv('META_PIXEL_ID', '1234567890')
    viewer.valor = null
    expect(await pixelParaVisitante()).toBe('1234567890')
    viewer.valor = { id: 'u', isGuest: true }
    expect(await pixelParaVisitante()).toBeUndefined()
    viewer.valor = { id: 'u', role: 'ALUMNO' }
    expect(await pixelParaVisitante()).toBeUndefined()
  })
})
