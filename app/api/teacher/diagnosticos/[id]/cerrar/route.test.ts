import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  leerDiagnostico: vi.fn(),
  cerrarDiagnostico: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({ leerDiagnostico: m.leerDiagnostico, cerrarDiagnostico: m.cerrarDiagnostico }))

import { POST } from './route'

const cerrar = (id = '12') => POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a' })
  m.leerDiagnostico.mockResolvedValue({ id: 12, classroomId: 3 })
  m.cerrarDiagnostico.mockResolvedValue(2)
})

describe('POST /api/teacher/diagnosticos/[id]/cerrar', () => {
  it('sin docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await cerrar()).status).toBe(403)
    expect(m.cerrarDiagnostico).not.toHaveBeenCalled()
  })

  it.each(['abc', '0', '-1'])('id %s: 400', async (id) => {
    expect((await cerrar(id)).status).toBe(400)
    expect(m.cerrarDiagnostico).not.toHaveBeenCalled()
  })

  it('diagnóstico ajeno: 404 y no cierra nada', async () => {
    m.leerDiagnostico.mockResolvedValue(null)
    const res = await cerrar()
    expect(res.status).toBe(404)
    expect(m.leerDiagnostico).toHaveBeenCalledWith('docente-a', 12)
    expect(m.cerrarDiagnostico).not.toHaveBeenCalled()
  })

  it('cierra lo abierto y dice cuántos', async () => {
    const res = await cerrar()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, cerrados: 2 })
    expect(m.cerrarDiagnostico).toHaveBeenCalledWith('docente-a', { id: 12, classroomId: 3 })
  })

  it('repetirla: 200 con cerrados 0', async () => {
    m.cerrarDiagnostico.mockResolvedValue(0)
    const res = await cerrar()
    expect(res.status).toBe(200)
    expect((await res.json()).cerrados).toBe(0)
  })

  it('error del servidor: 500', async () => {
    m.cerrarDiagnostico.mockRejectedValue(new Error('boom'))
    expect((await cerrar()).status).toBe(500)
  })
})
