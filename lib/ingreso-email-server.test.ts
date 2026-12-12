/**
 * LS287 · A quién le sale el mail del código de ingreso según el entorno. La regla del loop: fuera de producción real
 * (desarrollo, staging, un preview de Vercel, una base que no contesta) sólo se manda a delivered@resend.dev o a
 * ADMIN_EMAILS. Nada de esto manda nada: `fetch` y la base están mockeados.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ entorno: 'production' as string | 'falla', sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))

import { pedirCodigo } from '@/lib/ingreso-email-server'

const fetchMock = vi.fn()

function base(entorno: string | 'falla') {
  m.entorno = entorno
}

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockImplementation(async (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('deployment_env')) {
      if (m.entorno === 'falla') throw new Error('sin tabla')
      return [{ environment: m.entorno }]
    }
    if (texto.includes('COUNT(*)')) return [{ n: 1 }]
    return []
  })
  fetchMock.mockResolvedValue({ ok: true })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('AUTH_RESEND_KEY', 're_prueba')
  vi.stubEnv('AUTH_EMAIL_FROM', 'MaestrIA <no-responder@example.com>')
  vi.stubEnv('AUTH_SECRET', 'secreto-de-prueba')
  vi.stubEnv('ADMIN_EMAILS', 'admin@example.com')
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('VERCEL_ENV', 'production')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('LS287 · pedirCodigo: a quién se le manda', () => {
  it('producción real: sale a cualquier dirección', async () => {
    base('production')
    expect(await pedirCodigo('docente@example.com')).toBe('enviado')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).to).toEqual(['docente@example.com'])
  })

  it('un preview de Vercel con la base de producción no es producción real', async () => {
    vi.stubEnv('VERCEL_ENV', 'preview')
    base('production')
    expect(await pedirCodigo('docente@example.com')).toBe('omitido')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('si la base no dice en qué entorno está, no se asume producción', async () => {
    base('falla')
    expect(await pedirCodigo('docente@example.com')).toBe('omitido')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('staging: no a un docente, sí a ADMIN_EMAILS y a la dirección de prueba de Resend', async () => {
    base('staging')
    expect(await pedirCodigo('docente@example.com')).toBe('omitido')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await pedirCodigo('admin@example.com')).toBe('enviado')
    expect(await pedirCodigo('delivered@resend.dev')).toBe('enviado')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('desarrollo: no a un docente, sí a la dirección de prueba', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    vi.stubEnv('VERCEL_ENV', '')
    base('production')
    expect(await pedirCodigo('docente@example.com')).toBe('omitido')
    expect(await pedirCodigo('delivered@resend.dev')).toBe('enviado')
  })
})
