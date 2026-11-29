import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, filas } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  filas: { aulas: [] as Record<string, unknown>[] },
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const aula = (units: unknown) => ({
  id: 1,
  name: 'Física',
  status: 'active',
  teacher_program_id: 31,
  joined_at: '2026-11-01T00:00:00Z',
  subject_name: 'Física',
  nivel: 'Secundario',
  grado: '3er Año',
  icon_name: 'book-open',
  color_name: 'teal',
  units,
  pedagogy_profile: null,
  teacher_name: 'Docente Prueba AE',
})

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'guest_x', isGuest: true, displayName: 'Juan' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
    partes.join('?').includes('FROM classroom_members m') && partes.join('?').includes('JOIN classrooms c') ? filas.aulas : [],
  )
})

describe('GET /api/student/classrooms (AE3)', () => {
  it('programa sin unidades ([]): programaPendiente true', async () => {
    filas.aulas = [aula([])]
    const cuerpo = await (await GET()).json()
    expect(cuerpo.classrooms).toHaveLength(1)
    expect(cuerpo.classrooms[0].programaPendiente).toBe(true)
    expect(cuerpo.classrooms[0].units).toEqual([])
  })

  it('programa sin unidades (null): programaPendiente true y units []', async () => {
    filas.aulas = [aula(null)]
    const c = (await (await GET()).json()).classrooms[0]
    expect(c.programaPendiente).toBe(true)
    expect(c.units).toEqual([])
  })

  it('programa con unidades: programaPendiente false', async () => {
    filas.aulas = [aula([{ id: 'u1', title: 'Cinemática' }])]
    const c = (await (await GET()).json()).classrooms[0]
    expect(c.programaPendiente).toBe(false)
    expect(c.units).toHaveLength(1)
  })

  it('con dos aulas, cada una con su estado', async () => {
    filas.aulas = [{ ...aula([]), id: 1 }, { ...aula([{ id: 'u1' }]), id: 2 }]
    const cs = (await (await GET()).json()).classrooms
    expect(cs.map((c: { programaPendiente: boolean }) => c.programaPendiente)).toEqual([true, false])
  })

  it('sin sesión: lista vacía', async () => {
    getViewer.mockResolvedValue(null)
    expect(await (await GET()).json()).toEqual({ classrooms: [] })
  })
})
