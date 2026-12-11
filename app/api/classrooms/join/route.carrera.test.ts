import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS327d · El 429 del camino atómico (dos entradas a la vez que se pasan del tope): el aviso a Sentry dice que fue por carrera
 * y no inventa un conteo (antes decía `newGuests: limit`, como si se hubiera contado hasta el tope).
 */
const { captureGuestJoinCapReached, cap } = vi.hoisted(() => ({
  captureGuestJoinCapReached: vi.fn(),
  cap: { conteo: 3, limite: 20, crear: vi.fn() },
}))

vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) =>
    partes.join('?').includes('FROM classrooms c') ? [{ id: 5, name: 'Grupo', status: 'open', teacher_program_id: 1, teacher_id: 'doc', subject_name: 'Mate' }] : [],
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached }))
vi.mock('@/lib/origen-server', () => ({ registrarOrigen: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/vista-del-grupo-server', () => ({ pendientesSinRomper: async () => [], vistaDelGrupo: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: async () => null }))
vi.mock('@/lib/invitacion-al-entrar-server', () => ({ invitacionPorNombre: () => null, usarInvitacion: vi.fn() }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', guestCookieOptions: () => ({}), newGuestId: () => 'guest_x', signGuestToken: async () => 't' }))
vi.mock('@/lib/classroom-guest-cap', () => ({
  GUEST_CAP_REACHED_MESSAGE: 'tope',
  classroomDailyNewGuestLimit: () => cap.limite,
  countNewGuestsInClassroom: async () => cap.conteo,
  crearInvitadoEnGrupo: (...a: unknown[]) => cap.crear(...a),
}))

import { POST } from './route'

const entrar = () =>
  POST(new Request('http://x/api/classrooms/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'ABC234', displayName: 'Ana Pérez' }) }))

beforeEach(() => {
  captureGuestJoinCapReached.mockReset()
  cap.crear.mockReset()
})

describe('POST /api/classrooms/join · 429 por carrera', () => {
  it('el alta atómica dice que no hay lugar: 429, aviso «por carrera» y sin conteo inventado', async () => {
    cap.crear.mockResolvedValue(false)
    const res = await entrar()
    expect(res.status).toBe(429)
    expect((await res.json()).guestCapReached).toBe(true)
    expect(captureGuestJoinCapReached).toHaveBeenCalledTimes(1)
    const contexto = captureGuestJoinCapReached.mock.calls[0][0]
    expect(contexto).toMatchObject({ classroomId: 5, limit: 20, porCarrera: true })
    expect(contexto.newGuests).toBeUndefined()
  })

  it('el 429 del conteo previo sigue llevando el conteo real y no es «por carrera»', async () => {
    cap.conteo = 20
    const res = await entrar()
    cap.conteo = 3
    expect(res.status).toBe(429)
    expect(captureGuestJoinCapReached).toHaveBeenCalledWith({ classroomId: 5, newGuests: 20, limit: 20 })
  })
})
