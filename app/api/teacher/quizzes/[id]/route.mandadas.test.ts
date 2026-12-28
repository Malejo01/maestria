import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, getTeacherViewer, leerMandadas } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
  leerMandadas: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/mandadas-server', () => ({ leerMandadas }))

import { GET } from './route'

const pedir = () => GET(new Request('http://x'), { params: Promise.resolve({ id: '5' }) })
const fila = { id: 5, user_id: 'doc', title: 'T', tipo: 'diagnostico' }
const mandada = { classroomId: 1, grupo: '3.° A', hasta: null, desde: null, alumnos: null }

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockResolvedValue([fila])
  leerMandadas.mockResolvedValue(new Map())
})

describe('GET /api/teacher/quizzes/[id] · C496, a quién se mandó', () => {
  it('trae `mandadas` leyendo solo ese cuestionario de esa docente', async () => {
    leerMandadas.mockResolvedValue(new Map([[5, [mandada]]]))
    const res = await pedir()
    expect(res.status).toBe(200)
    expect((await res.json()).quiz.mandadas).toEqual([mandada])
    expect(leerMandadas).toHaveBeenCalledWith('doc', 5)
  })

  it('sin mandar no agrega el campo', async () => {
    expect((await (await pedir()).json()).quiz).toEqual(fila)
  })

  it('si esa lectura falla, la tarea se abre igual', async () => {
    leerMandadas.mockRejectedValue(new Error('x'))
    const res = await pedir()
    expect(res.status).toBe(200)
    expect((await res.json()).quiz).toEqual(fila)
  })

  it('una tarea ajena o inexistente no lee nada más', async () => {
    sqlMock.mockResolvedValue([])
    expect((await pedir()).status).toBe(404)
    expect(leerMandadas).not.toHaveBeenCalled()
  })
})
