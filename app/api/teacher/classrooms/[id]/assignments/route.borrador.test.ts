import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, getOwnedClassroom, estado } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  estado: { hayColumna: true, falla: false, borrador: 'true' as string | null },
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

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { BORRADOR } from '@/lib/textos'
import { POST } from './route'

const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const pedir = () =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4 }) }), { params: Promise.resolve({ id: '9' }) })

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  estado.hayColumna = true
  estado.borrador = 'true'
  estado.falla = false
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9, teacher_program_id: 31, status: 'active' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: estado.hayColumna }]
    if (q.includes("->> 'borrador'")) {
      if (estado.falla) throw new Error('caída')
      return [{ borrador: estado.hayColumna ? estado.borrador : null }]
    }
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31 }]
    if (q.includes('INSERT INTO classroom_assignments')) return [{ id: 50 }]
    return []
  })
})

describe('POST assignments · AM5: un borrador no se asigna', () => {
  it('409 con el texto claro y sin asignar nada', async () => {
    const res = await pedir()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(BORRADOR.noSePuede)
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('ya guardado (borrador = false): se asigna como siempre', async () => {
    estado.borrador = 'false'
    const res = await pedir()
    expect(res.status).not.toBe(409)
  })

  it('si no se pudo saber si es borrador: 503 y no asigna', async () => {
    estado.falla = true
    const res = await pedir()
    expect(res.status).toBe(503)
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('sin la 058 (válvula): se asigna como antes', async () => {
    estado.hayColumna = false
    const res = await pedir()
    expect(res.status).not.toBe(409)
  })
})
