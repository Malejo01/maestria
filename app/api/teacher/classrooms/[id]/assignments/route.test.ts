import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, getOwnedClassroom } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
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

import { PROGRAMA_PENDIENTE } from '@/lib/textos'
import { POST } from './route'

const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const pedir = (cuerpo: BodyInit = JSON.stringify({ teacherQuizId: 4 })) =>
  POST(new Request('http://x', { method: 'POST', body: cuerpo }), { params: Promise.resolve({ id: '9' }) })

let programa: { subject_name: string | null; units: unknown }[]

beforeEach(() => {
  vi.clearAllMocks()
  programa = [{ subject_name: 'Física', units: [] }]
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9, teacher_program_id: 31, status: 'active' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return programa
    return []
  })
})

describe('POST /api/teacher/classrooms/[id]/assignments (AE3)', () => {
  it('materia sin programa: 400 con el texto de «mandar», antes de leer el cuerpo', async () => {
    const res = await pedir('esto no es json')
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(PROGRAMA_PENDIENTE.bloqueo.mandar('Física'))
    expect(textos().some((q) => q.includes('teacher_quizzes'))).toBe(false)
  })

  it('programa guardado como texto JSON vacío: también 400', async () => {
    programa = [{ subject_name: 'Física', units: '[]' }]
    expect((await pedir()).status).toBe(400)
  })

  it('sin nombre de materia: el texto genérico', async () => {
    programa = [{ subject_name: null, units: [] }]
    expect((await (await pedir()).json()).error).toBe(PROGRAMA_PENDIENTE.bloqueo.sinNombre)
  })

  it('con programa: no lo bloquea (sigue a validar el cuestionario)', async () => {
    programa = [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
    const res = await pedir()
    // El cuestionario no existe en el doble: llega a la validación siguiente, no al bloqueo.
    expect(res.status).toBe(403)
    expect(textos().some((q) => q.includes('teacher_quizzes'))).toBe(true)
  })

  it('LS278: con programa, un cuerpo que no es JSON da 400, no 500', async () => {
    programa = [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
    expect((await pedir('esto no es json')).status).toBe(400)
  })

  it('aula que no es del docente: 404, antes de mirar el programa', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    expect((await pedir()).status).toBe(404)
    expect(textos().some((q) => q.includes('teacher_programs'))).toBe(false)
  })
})
