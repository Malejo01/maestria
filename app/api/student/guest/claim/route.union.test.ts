import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BS0b2 · El claim a Google con la cookie de un invitado ya UNIDO sigue un solo salto hasta el invitado vigente. */
const { getSession, verifyGuestToken, sqlMock, traspasar } = vi.hoisted(() => ({ getSession: vi.fn(), verifyGuestToken: vi.fn(), sqlMock: vi.fn(), traspasar: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 't' }) }) }))
vi.mock('@/lib/auth-session', () => ({ getSession }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: vi.fn() }))
vi.mock('@/lib/destinatario-server', () => ({ traspasarDeInvitadoACuenta: traspasar }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  getSession.mockResolvedValue({ user: { id: 'cuenta1', name: 'Ana' } })
  verifyGuestToken.mockResolvedValue('guest_nuevo')
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('LEFT JOIN users s') ? lectura : []))
})
let lectura: unknown[] = []

describe('POST /api/student/guest/claim · invitado unido', () => {
  it('unido a un invitado vigente: traspasa lo del VIEJO a la cuenta (un salto)', async () => {
    lectura = [{ id: 'guest_nuevo', claimed_by_user_id: 'guest_viejo', sucesor_id: 'guest_viejo' }]
    const res = await POST()
    expect((await res.json()).claimed).toBe(true)
    expect(traspasar).toHaveBeenCalledWith('guest_viejo', 'cuenta1')
  })
  it('la cadena no sigue más allá de un salto: si el viejo también está reclamado, es «ya_reclamado» y no mueve nada', async () => {
    lectura = [{ id: 'guest_nuevo', claimed_by_user_id: 'guest_viejo', sucesor_id: null }]
    const res = await POST()
    expect(await res.json()).toMatchObject({ claimed: false, reason: 'ya_reclamado' })
    expect(traspasar).not.toHaveBeenCalled()
  })
})
