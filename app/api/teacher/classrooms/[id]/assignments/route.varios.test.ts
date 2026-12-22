import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, getOwnedClassroom, filas } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  filas: { previa: [] as { para_varios: string | null }[] },
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom,
  getClassroomAssignments: vi.fn(async () => []),
  parseOptionalDate: vi.fn(() => null),
  parseOptionalPositiveInt: vi.fn(() => null),
}))

import { TAREA_PARA_VARIOS } from '@/lib/textos'
import { POST } from './route'

const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const pedir = () =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4 }) }), { params: Promise.resolve({ id: '9' }) })

beforeEach(() => {
  vi.clearAllMocks()
  filas.previa = []
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9, teacher_program_id: 31, status: 'active' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31 }]
    if (q.includes("to_jsonb(a) ->> 'para_varios'")) return filas.previa
    if (q.includes('INSERT INTO classroom_assignments')) return [{ id: 50 }]
    return []
  })
})

describe('POST /api/teacher/classrooms/[id]/assignments (AD3a) · una tarea que ya es para varios', () => {
  it('409 con el texto de TAREA_PARA_VARIOS y sin hacer el upsert', async () => {
    filas.previa = [{ para_varios: 'true' }]
    const res = await pedir()
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: TAREA_PARA_VARIOS.yaMandada, codigo: 'yaMandada' })
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
    expect(textos().some((q) => q.includes('UPDATE teacher_quizzes'))).toBe(false)
  })

  it('la consulta busca por el grupo y el cuestionario', async () => {
    filas.previa = [{ para_varios: 'true' }]
    await pedir()
    const llamada = sqlMock.mock.calls.find(([p]) => (p as TemplateStringsArray).join('?').includes("to_jsonb(a) ->> 'para_varios'"))!
    expect(llamada.slice(1)).toEqual([9, 4])
  })

  it('una tarea previa del grupo (para_varios false o null): se reasigna como siempre', async () => {
    for (const para_varios of ['false', null]) {
      sqlMock.mockClear()
      filas.previa = [{ para_varios }]
      const res = await pedir()
      expect(res.status).toBe(200)
      expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(true)
    }
  })

  it('sin tarea previa: se asigna (200)', async () => {
    filas.previa = []
    expect((await pedir()).status).toBe(200)
  })

  it('sin la 052 (la columna no existe, to_jsonb da null): se asigna como siempre', async () => {
    filas.previa = [{ para_varios: null }]
    expect((await pedir()).status).toBe(200)
  })
})
