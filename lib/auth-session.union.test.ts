import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BS0b2 · Un invitado unido a otro («es la misma persona») sigue la cookie hasta el invitado viejo; uno reclamado por una cuenta, no. */
const { authMock, cookieGet, verifyGuestToken, sqlMock } = vi.hoisted(() => ({ authMock: vi.fn(), cookieGet: vi.fn(), verifyGuestToken: vi.fn(), sqlMock: vi.fn() }))
vi.mock('react', async (original) => ({ ...((await original()) as Record<string, unknown>), cache: <T,>(fn: T): T => fn }))
vi.mock('@/auth', () => ({ auth: authMock }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: cookieGet }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'invitado', verifyGuestToken }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))

import { getViewer } from './auth-session'

beforeEach(() => {
  vi.clearAllMocks()
  authMock.mockResolvedValue(null)
  cookieGet.mockReturnValue('token')
  verifyGuestToken.mockResolvedValue('guest_nuevo')
})

describe('getViewer · invitado unido', () => {
  it('reclamado por otro invitado vigente: entra como el invitado viejo, con su nombre', async () => {
    sqlMock.mockResolvedValue([{ id: 'guest_nuevo', name: 'Ana', claimed_by_user_id: 'guest_viejo', sucesor_id: 'guest_viejo', sucesor_name: 'Ana Pérez' }])
    expect(await getViewer()).toEqual({ id: 'guest_viejo', role: 'ALUMNO', isGuest: true, displayName: 'Ana Pérez', email: null })
  })
  it('reclamado por una cuenta (no hay sucesor invitado): null, como siempre', async () => {
    sqlMock.mockResolvedValue([{ id: 'guest_nuevo', name: 'Ana', claimed_by_user_id: 'u1', sucesor_id: null, sucesor_name: null }])
    expect(await getViewer()).toBeNull()
  })
  it('sin reclamar: él mismo', async () => {
    sqlMock.mockResolvedValue([{ id: 'guest_nuevo', name: 'Ana', claimed_by_user_id: null }])
    expect((await getViewer())?.id).toBe('guest_nuevo')
  })
})
