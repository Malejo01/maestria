import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BJ3 · Al reclamar el progreso del invitado, la barra del alumno se recalcula para la cuenta. Datos ficticios. */
const m = vi.hoisted(() => ({ escribir: vi.fn(), sql: vi.fn(), traspasar: vi.fn(async () => undefined) }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/auth', () => ({ auth: async () => ({ user: { id: 'cuenta-1', name: 'Ana' } }) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'token' }) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => 'invitado-1' }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: async () => undefined }))
vi.mock('@/lib/destinatario-server', () => ({ traspasarDeInvitadoACuenta: m.traspasar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.escribir }))

import { POST } from './route'

beforeEach(() => {
  m.escribir.mockReset()
  m.sql.mockReset()
  m.traspasar.mockClear()
})

describe('POST /api/student/guest/claim · contexto del alumno', () => {
  it('si reclamó, recalcula el contexto de la cuenta', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    const res = await POST()
    expect((await res.json()).claimed).toBe(true)
    expect(m.escribir).toHaveBeenCalledWith('cuenta-1')
  })

  it('BV5 · pasa al invitado y a la cuenta al traspaso de las materias (que archiva las repetidas y mueve el resto)', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    await POST()
    expect(m.traspasar).toHaveBeenCalledWith('invitado-1', 'cuenta-1')
  })

  it('BV5 · si el traspaso de las materias falla, el invitado no queda reclamado (se puede reintentar)', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: null }]).mockResolvedValue([])
    m.traspasar.mockRejectedValueOnce(new Error('la base se cayó'))
    const res = await POST()
    expect(res.status).toBe(500)
    expect(m.sql.mock.calls.some(([partes]) => String((partes as string[]).join('?')).includes('claimed_by_user_id = '))).toBe(false)
  })

  it('si ya estaba reclamado, no toca nada', async () => {
    m.sql.mockResolvedValueOnce([{ id: 'invitado-1', claimed_by_user_id: 'otra' }])
    await POST()
    expect(m.escribir).not.toHaveBeenCalled()
  })
})
