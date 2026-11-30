import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, filas } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  filas: { aulas: [] as Record<string, unknown>[], tareas: [] as Record<string, unknown>[] },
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
    partes.join('?').includes('FROM classroom_members m') && partes.join('?').includes('JOIN classrooms c')
      ? filas.aulas
      : partes.join('?').includes('FROM classroom_assignments a') && partes.join('?').includes('JOIN teacher_quizzes q')
        ? filas.tareas
        : [],
  )
  filas.tareas = []
})

const tarea = (id: number, tipo: string | null) => ({
  id,
  classroom_id: 1,
  teacher_quiz_id: 100 + id,
  opens_at: null,
  due_at: null,
  max_attempts: 1,
  created_at: '2026-11-02T00:00:00Z',
  title: `Tarea ${id}`,
  mode: 'practice',
  question_count: 5,
  tipo,
  solo_user_id: null,
  solo_invitacion_id: null,
  attempts_used: 0,
  best_score: null,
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

describe('GET /api/student/classrooms (AD1) · tipo de cada asignación', () => {
  it("'diagnostico' se conserva y todo lo demás es 'tarea'", async () => {
    filas.aulas = [aula([{ id: 'u1' }])]
    filas.tareas = [tarea(1, 'diagnostico'), tarea(2, 'tarea'), tarea(3, null), tarea(4, 'cualquier-cosa')]
    const asignaciones = (await (await GET()).json()).classrooms[0].assignments
    expect(asignaciones.map((a: { id: number; tipo: string }) => [a.id, a.tipo])).toEqual([
      [1, 'diagnostico'],
      [2, 'tarea'],
      [3, 'tarea'],
      [4, 'tarea'],
    ])
  })

  it('sin la 027 (to_jsonb da NULL): es tarea', async () => {
    filas.aulas = [aula([{ id: 'u1' }])]
    filas.tareas = [tarea(7, null)]
    expect((await (await GET()).json()).classrooms[0].assignments[0].tipo).toBe('tarea')
  })

  it('un aula sin tareas: assignments vacío', async () => {
    filas.aulas = [aula([{ id: 'u1' }])]
    expect((await (await GET()).json()).classrooms[0].assignments).toEqual([])
  })
})
