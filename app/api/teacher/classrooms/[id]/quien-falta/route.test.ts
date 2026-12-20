import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, getOwnedClassroom, sqlMock, captureRouteFailure, invitados } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  sqlMock: vi.fn(),
  captureRouteFailure: vi.fn(),
  invitados: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/alumnos-docente-server', () => ({ invitadosSinEntrarDelGrupo: invitados }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (f: unknown[]) => f }))

import { GET } from './route'

const pedir = (consulta = '?tareas=1', id = '4') => GET(new Request(`http://x/${consulta}`), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'docente' })
  getOwnedClassroom.mockResolvedValue({ id: 4 })
  invitados.mockResolvedValue([])
})

describe('GET /api/teacher/classrooms/[id]/quien-falta (CE5)', () => {
  it('sin docente: 403', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await pedir()).status).toBe(403)
  })
  it('grupo de otra docente: 404 y sin lecturas', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    expect((await pedir()).status).toBe(404)
    expect(getOwnedClassroom).toHaveBeenCalledWith(4, 'docente')
    expect(sqlMock).not.toHaveBeenCalled()
  })
  it('un solo pedido: tres lecturas de la base para todas las tareas y el cuerpo por tarea', async () => {
    sqlMock
      .mockResolvedValueOnce([{ id: 1, solo_user_id: null, solo_invitacion_id: null }, { id: 2, solo_user_id: null, solo_invitacion_id: null }])
      .mockResolvedValueOnce([{ user_id: 'a', display_name: 'Ana' }, { user_id: 'b', display_name: 'Bruno' }])
      .mockResolvedValueOnce([{ assignment_id: 1, user_id: 'a' }])
    const res = await pedir('?tareas=1,2')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ tareas: [{ tareaId: 1, faltan: ['Bruno'], total: 1 }, { tareaId: 2, faltan: ['Ana', 'Bruno'], total: 2 }] })
    expect(sqlMock).toHaveBeenCalledTimes(3)
  })
  it('si la lectura falla: 500 y se registra', async () => {
    sqlMock.mockRejectedValue(new Error('boom'))
    expect((await pedir()).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalled()
  })
})
