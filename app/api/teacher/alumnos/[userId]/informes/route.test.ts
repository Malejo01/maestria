import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, crear } = vi.hoisted(() => ({ getTeacherViewer: vi.fn(), crear: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/informe-familia-server', () => ({
  informesDisponibles: async () => true,
  crearLinkDeInforme: crear,
  linksDelAlumno: vi.fn(),
}))
vi.mock('@/lib/informe-examenes-server', () => ({ examenesDelAlumno: async () => [] }))

import { POST } from './route'

const pedir = (userId: string) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ proximosPasos: 'x' }) }), { params: Promise.resolve({ userId }) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  crear.mockResolvedValue(null)
})

describe('POST /api/teacher/alumnos/[userId]/informes · LS273', () => {
  it('un alumno que no es del docente: 404 (ajeno = inexistente)', async () => {
    expect((await pedir('ajeno')).status).toBe(404)
  })
  it('un id con codificación rota no es un error del servidor: 404', async () => {
    const res = await pedir('%E0%A4%A')
    expect(res.status).toBe(404)
    expect(crear).not.toHaveBeenCalled()
  })
  it('sin sesión de docente: 401 y no mira nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await pedir('a')).status).toBe(401)
    expect(crear).not.toHaveBeenCalled()
  })
})
