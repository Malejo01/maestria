import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { actual: null as { id: string; isGuest: boolean } | null },
  activas: vi.fn(),
  puede: vi.fn(),
  unirse: vi.fn(),
  cursos: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/instituciones', () => ({ institucionesActivas: m.activas }))
vi.mock('@/lib/instituciones-server', () => ({ puedeSumarseComoDocente: m.puede, unirseConInvitacion: m.unirse }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.cursos }))

import { POST } from './route'

const post = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ token: 'T'.repeat(43) }) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'stg-cw2-nueva', isGuest: false }
  m.activas.mockReturnValue(true)
  m.puede.mockResolvedValue(true)
  m.unirse.mockResolvedValue({ ok: true, institucion: 'Instituto Ejemplo' })
  m.cursos.mockResolvedValue(true)
})

describe('POST /api/teacher/institucion/unirse (CW2)', () => {
  it('sin la válvula: 404 sin leer nada', async () => {
    m.activas.mockReturnValue(false)
    expect((await post()).status).toBe(404)
    expect(m.unirse).not.toHaveBeenCalled()
  })

  it('con rol NULL o DOCENTE (puede = true): 200 con la institución y `cursos`', async () => {
    const res = await post()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ institucion: 'Instituto Ejemplo', cursos: true })
    expect(m.unirse).toHaveBeenCalledWith('stg-cw2-nueva', 'T'.repeat(43))
  })

  it('si preguntar por los cursos falla, `cursos` es false y igual sumó', async () => {
    m.cursos.mockRejectedValue(new Error('x'))
    expect(await (await post()).json()).toEqual({ institucion: 'Instituto Ejemplo', cursos: false })
  })

  it('con ALUMNO: 401 y no intenta gastar el token', async () => {
    m.puede.mockResolvedValue(false)
    expect((await post()).status).toBe(401)
    expect(m.unirse).not.toHaveBeenCalled()
  })

  it('invitado o sin sesión: 401', async () => {
    m.viewer.actual = { id: 'g', isGuest: true }
    expect((await post()).status).toBe(401)
    m.viewer.actual = null
    expect((await post()).status).toBe(401)
    expect(m.unirse).not.toHaveBeenCalled()
  })

  it('409 si ya integra, 410 si el link no sirve, 404 si se apagó', async () => {
    m.unirse.mockResolvedValue({ ok: false, motivo: 'ya_integra' })
    expect((await post()).status).toBe(409)
    m.unirse.mockResolvedValue({ ok: false, motivo: 'invalido' })
    expect((await post()).status).toBe(410)
    m.unirse.mockResolvedValue({ ok: false, motivo: 'apagado' })
    expect((await post()).status).toBe(404)
  })
})
