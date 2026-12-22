import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { DELETE } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockResolvedValue([{ id: 3 }, { id: 5 }])
})

describe('DELETE /api/teacher/quizzes/borradores · EQB1.3', () => {
  it('borra solo los borradores de la docente y dice cuáles', async () => {
    const res = await DELETE()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ success: true, ids: [3, 5] })
    const [partes, ...valores] = sqlMock.mock.calls[0]
    const q = (partes as TemplateStringsArray).join('?')
    expect(q).toMatch(/DELETE FROM teacher_quizzes/)
    expect(q).toMatch(/user_id = \?/)
    expect(q).toMatch(/->> 'borrador' = 'true'/)
    expect(valores).toEqual(['doc'])
  })
  it('sin sesión: 401 y no toca la base', async () => {
    getViewer.mockResolvedValue(null)
    getTeacherViewer.mockResolvedValue(null)
    const res = await DELETE()
    expect(res.status).toBe(401)
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('un alumno no es docente: 403', async () => {
    getTeacherViewer.mockResolvedValue(null)
    const res = await DELETE()
    expect(res.status).toBe(403)
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('si la base falla, 500 con mensaje', async () => {
    sqlMock.mockRejectedValue(new Error('boom'))
    expect((await DELETE()).status).toBe(500)
  })
})
