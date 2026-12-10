import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BJ3 · Al reclamar el progreso del invitado, la barra del alumno se recalcula para la cuenta. Datos ficticios. */
const m = vi.hoisted(() => ({ escribir: vi.fn(), sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: 'cuenta-1', name: 'Ana' } }) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => 'invitado-1' }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: async () => undefined }))
vi.mock('@/lib/destinatario-server', () => ({ traspasarDeInvitadoACuenta: async () => undefined }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.escribir }))

import { POST } from './route'

beforeEach(() => {
  m.escribir.mockReset()
  m.sql.mockReset()
})

describe('POST /api/student/guest/claim · contexto del alumno', () => {
  it('si reclamó, recalcula el contexto de la cuenta', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    const res = await POST()
    expect((await res.json()).claimed).toBe(true)
    expect(m.escribir).toHaveBeenCalledWith('cuenta-1')
  })

  it('si ya estaba reclamado, no toca nada', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: 'otra' }])
    await POST()
    expect(m.escribir).not.toHaveBeenCalled()
  })
})
