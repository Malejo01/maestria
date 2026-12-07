import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AT3 · La tarjeta del grupo cuenta como el cupo: los que entraron y los invitados que no. */
const lectura = vi.hoisted(() => ({ falla: false, lugares: new Map<number, { entraron: number; invitados: number; total: number }>() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({ createUniqueJoinCode: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/classroom-guest-cap', () => ({ classroomDailyNewGuestLimit: () => 10, countNewGuestsInClassroom: vi.fn(async () => 0) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaCrearGrupo: vi.fn(), bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  lugaresPorGrupoDelDocente: async () => {
    if (lectura.falla) throw new Error('x')
    return lectura.lugares
  },
}))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => [{ id: 4, name: '3.º B', member_count: 25, assignment_count: 2 }, { id: 5, name: '1.º A', member_count: 3, assignment_count: 0 }]) }))

import { GET } from './route'

beforeEach(() => {
  lectura.falla = false
  lectura.lugares = new Map()
})

describe('GET /api/teacher/classrooms (AT3)', () => {
  it('trae los invitados sin entrar y el total de cada grupo', async () => {
    lectura.lugares = new Map([[4, { entraron: 25, invitados: 2, total: 27 }]])
    const { classrooms } = await (await GET()).json()
    expect(classrooms[0]).toMatchObject({ member_count: 25, invited_count: 2, student_count: 27 })
    // Un grupo sin invitaciones ni miembros en la lectura: cuenta a los que entraron.
    expect(classrooms[1]).toMatchObject({ member_count: 3, invited_count: 0, student_count: 3 })
  })

  it('si falla la lectura de lugares, la tarjeta cuenta sólo a los que entraron', async () => {
    lectura.falla = true
    const { classrooms } = await (await GET()).json()
    expect(classrooms[0]).toMatchObject({ invited_count: 0, student_count: 25 })
  })
})
