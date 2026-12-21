import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BS0b2 · Entrar con un nombre que ya está en el grupo: se pregunta antes de crear a otro; «Soy otra persona» entra como siempre. */
const { hayInvitadoConEseNombre, crear } = vi.hoisted(() => ({ hayInvitadoConEseNombre: vi.fn(), crear: vi.fn() }))

vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray) =>
    partes.join('?').includes('FROM classrooms c') ? [{ id: 5, name: 'Grupo', status: 'open', teacher_program_id: 1, teacher_id: 'doc', subject_name: 'Mate' }] : [],
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn().mockResolvedValue(null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn(), captureGuestJoinCapReached: vi.fn() }))
vi.mock('@/lib/origen-server', () => ({ registrarOrigen: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/vista-del-grupo-server', () => ({ pendientesSinRomper: async () => [], vistaDelGrupo: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ motivoSinLugarEnElGrupo: async () => null }))
vi.mock('@/lib/invitacion-al-entrar-server', () => ({ invitacionPorNombre: () => null, usarInvitacion: vi.fn() }))
vi.mock('@/lib/links-personales-server', () => ({ hayInvitadoConEseNombre }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', guestCookieOptions: () => ({}), newGuestId: () => 'guest_x', signGuestToken: async () => 't' }))
vi.mock('@/lib/classroom-guest-cap', () => ({
  GUEST_CAP_REACHED_MESSAGE: 'tope',
  classroomDailyNewGuestLimit: () => 20,
  countNewGuestsInClassroom: async () => 0,
  crearInvitadoEnGrupo: (...a: unknown[]) => crear(...a),
}))

import { POST } from './route'

const entrar = (extra: object = {}) =>
  POST(new Request('http://x/api/classrooms/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'ABC234', displayName: 'Ana Pérez', ...extra }) }))

beforeEach(() => {
  vi.clearAllMocks()
  crear.mockResolvedValue(true)
  hayInvitadoConEseNombre.mockResolvedValue(false)
})

describe('POST /api/classrooms/join · nombre repetido', () => {
  it('con el nombre ya en el grupo: 409 «¿Ya entraste antes?» y NO crea a otro invitado', async () => {
    hayInvitadoConEseNombre.mockResolvedValue(true)
    const res = await entrar()
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ nombreRepetido: true, error: '¿Ya entraste antes a este grupo?' })
    expect(crear).not.toHaveBeenCalled()
    expect(hayInvitadoConEseNombre).toHaveBeenCalledWith(5, 'Ana Pérez')
  })

  it('«Soy otra persona» (otraPersona: true) entra como siempre', async () => {
    hayInvitadoConEseNombre.mockResolvedValue(true)
    const res = await entrar({ otraPersona: true })
    expect(res.status).toBe(200)
    expect(crear).toHaveBeenCalledTimes(1)
  })

  it('un nombre nuevo entra sin preguntar nada', async () => {
    expect((await entrar()).status).toBe(200)
    expect(crear).toHaveBeenCalledTimes(1)
  })

  it('si la pregunta falla (la base), se entra como hoy', async () => {
    hayInvitadoConEseNombre.mockRejectedValue(new Error('x'))
    expect((await entrar()).status).toBe(200)
  })
})
