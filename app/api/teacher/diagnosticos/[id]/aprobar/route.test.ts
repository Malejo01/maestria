import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  leerDiagnostico: vi.fn(),
  aprobarYAsignar: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/diagnostico-server', () => ({ leerDiagnostico: m.leerDiagnostico, aprobarYAsignar: m.aprobarYAsignar }))

import { POST } from './route'

const aprobar = (cuerpo: unknown, id = '12') =>
  POST(new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }), {
    params: Promise.resolve({ id }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a' })
  m.leerDiagnostico.mockResolvedValue({ id: 12, classroomId: 3 })
  m.aprobarYAsignar.mockResolvedValue('asignado')
})

describe('POST /api/teacher/diagnosticos/[id]/aprobar', () => {
  it('sin docente: 403 y no toca nada', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await aprobar({ quizId: 5 })).status).toBe(403)
    expect(m.leerDiagnostico).not.toHaveBeenCalled()
    expect(m.aprobarYAsignar).not.toHaveBeenCalled()
  })

  it.each([[{}], [{ quizId: 'x' }], [{ quizId: 0 }], [{ quizId: 1.5 }], ['no es json']])('pedido inválido %j: 400', async (cuerpo) => {
    expect((await aprobar(cuerpo)).status).toBe(400)
    expect(m.aprobarYAsignar).not.toHaveBeenCalled()
  })

  it('id de diagnóstico no numérico: 400', async () => {
    expect((await aprobar({ quizId: 5 }, 'abc')).status).toBe(400)
  })

  it('diagnóstico de otro docente: 404 y no asigna', async () => {
    m.leerDiagnostico.mockResolvedValue(null)
    const res = await aprobar({ quizId: 5 })
    expect(res.status).toBe(404)
    expect(m.leerDiagnostico).toHaveBeenCalledWith('docente-a', 12)
    expect(m.aprobarYAsignar).not.toHaveBeenCalled()
  })

  it('cuestionario que no es de este diagnóstico o de este docente: 404', async () => {
    m.aprobarYAsignar.mockResolvedValue('no_es_tuyo')
    expect((await aprobar({ quizId: 99 })).status).toBe(404)
  })

  it('sigue sin aprobar (pending_share): 409', async () => {
    m.aprobarYAsignar.mockResolvedValue('sin_aprobar')
    const res = await aprobar({ quizId: 5 })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/aprobar/i)
  })

  it('aprobado: asigna con el docente, el diagnóstico y el quiz pedidos', async () => {
    const res = await aprobar({ quizId: 5 })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, resultado: 'asignado' })
    expect(m.aprobarYAsignar).toHaveBeenCalledWith({ teacherId: 'docente-a', diagnostico: { id: 12, classroomId: 3 }, quizId: 5 })
  })

  it('idempotente: repetirla da 200 con ya_asignado', async () => {
    m.aprobarYAsignar.mockResolvedValue('ya_asignado')
    const res = await aprobar({ quizId: 5 })
    expect(res.status).toBe(200)
    expect((await res.json()).resultado).toBe('ya_asignado')
  })

  it('error del servidor: 500', async () => {
    m.aprobarYAsignar.mockRejectedValue(new Error('boom'))
    expect((await aprobar({ quizId: 5 })).status).toBe(500)
  })
})
