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

describe('POST /api/teacher/alumnos/[userId]/informes · LS413', () => {
  const con = (proximosPasos: string) =>
    POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ proximosPasos }) }), { params: Promise.resolve({ userId: 'a' }) })
  it('próximos pasos de más de 800 caracteres: 400 con el tope y no arma el link (antes se cortaba sin avisar)', async () => {
    const res = await con('a'.repeat(801))
    expect(res.status).toBe(400)
    expect((await res.json()).error).toContain('800')
    expect(crear).not.toHaveBeenCalled()
  })
  it('de 800 justos pasa', async () => {
    crear.mockResolvedValue({ token: 't', venceEl: '2026-12-31' })
    expect((await con('a'.repeat(800))).status).toBe(200)
  })
})
