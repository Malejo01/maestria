import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AT3 · La tarjeta del grupo cuenta como el cupo: los que entraron y los invitados que no. */
const lectura = vi.hoisted(() => ({
  falla: false,
  lugares: new Map<number, { entraron: number; invitados: number; total: number }>(),
  porCodigo: new Map<number, number>(),
  plan: { estado: 'gratis', tipo: 'particular', modalidad: 'curso' },
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/classrooms-server', () => ({ createUniqueJoinCode: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/classroom-guest-cap', () => ({ classroomDailyNewGuestLimit: () => 10, countNewGuestsInClassroom: vi.fn(async () => 0) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaCrearGrupo: vi.fn(), bloqueoParaGenerar: vi.fn(), resumenDelPlan: vi.fn(async () => lectura.plan) }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  lugaresDeLosCursos: async () => {
    if (lectura.falla) throw new Error('x')
    return { porGrupo: lectura.lugares, porCodigo: lectura.porCodigo }
  },
}))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => [{ id: 4, name: '3.º B', status: 'open', member_count: 25, assignment_count: 2 }, { id: 5, name: '1.º A', status: 'open', member_count: 3, assignment_count: 0 }]) }))

import { GET } from './route'

beforeEach(() => {
  lectura.falla = false
  lectura.lugares = new Map()
  lectura.porCodigo = new Map()
  lectura.plan = { estado: 'gratis', tipo: 'particular', modalidad: 'curso' }
})

describe('GET /api/teacher/classrooms (AT3)', () => {
  it('trae los invitados sin entrar y el total de cada grupo', async () => {
    lectura.lugares = new Map([[4, { entraron: 25, invitados: 2, total: 27 }]])
    const { classrooms } = await (await GET()).json()
    expect(classrooms[0]).toMatchObject({ member_count: 25, invited_count: 2, student_count: 27 })
    // Un grupo sin invitaciones ni miembros en la lectura: cuenta a los que entraron.
    expect(classrooms[1]).toMatchObject({ member_count: 3, invited_count: 0, student_count: 3 })
    expect(classrooms[1].sinContarInvitados).toBeUndefined()
  })

  it('si falla la lectura de lugares, la tarjeta cuenta sólo a los que entraron', async () => {
    lectura.falla = true
    const { classrooms } = await (await GET()).json()
    expect(classrooms[0]).toMatchObject({ invited_count: 0, student_count: 25, sinContarInvitados: true })
  })
})

describe('GET /api/teacher/classrooms · recibePorLink (EQB28.2)', () => {
  const recibe = async () => (await (await GET()).json()).classrooms.map((c: { recibePorLink: boolean }) => c.recibePorLink)
  const conCursoEnElCuatro = () => (lectura.porCodigo = new Map([[4, 3]]))

  it('en el gratis, con un curso ya usado, el otro no recibe (la regla de cursoTieneLugar)', async () => {
    conCursoEnElCuatro()
    expect(await recibe()).toEqual([true, false])
  })

  it('si ninguno tiene alumnos por código, reciben todos', async () => {
    expect(await recibe()).toEqual([true, true])
  })

  it.each([
    { estado: 'activo', tipo: 'particular', modalidad: 'curso' },
    { estado: 'exento', tipo: 'particular', modalidad: 'curso' },
    { estado: 'gratis', tipo: 'particular', modalidad: 'particular' },
  ])('plan $estado, modalidad $modalidad: como antes', async (plan) => {
    conCursoEnElCuatro()
    lectura.plan = plan
    expect(await recibe()).toEqual([true, true])
  })
})
