import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getViewer, sqlMock } = vi.hoisted(() => ({ getViewer: vi.fn(), sqlMock: vi.fn(async () => []) }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/modalidad-server', () => ({ guardarModalidad: vi.fn() }))
vi.mock('@/lib/mails-bienvenida-server', () => ({ enviarBienvenida1: vi.fn(), rolYAltaDe: vi.fn() }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))

import { PATCH } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'u1', isGuest: false, role: null, email: 'a@x.com', displayName: '' })
})

describe('PATCH /api/user/profile · LS285', () => {
  it('un cuerpo que no es JSON da 400, no 500', async () => {
    const res = await PATCH(new Request('http://x', { method: 'PATCH', body: 'no es json' }))
    expect(res.status).toBe(400)
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('un invitado no cambia perfiles: 401', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true, role: 'ALUMNO', email: null, displayName: '' })
    expect((await PATCH(new Request('http://x', { method: 'PATCH', body: '{"role":"DOCENTE"}' }))).status).toBe(401)
  })
})
