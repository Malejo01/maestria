import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, getOwnedClassroom, crearTareaParaAlumnos, bloqueoIndividual } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  crearTareaParaAlumnos: vi.fn(),
  bloqueoIndividual: vi.fn(),
}))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: vi.fn(async () => null), bloqueoIndividual }))
vi.mock('@/lib/destinatarios-server', () => ({ crearTareaParaAlumnos }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom,
  getClassroomAssignments: vi.fn(async () => []),
  parseOptionalDate: vi.fn((v: unknown) => (v ? new Date(v as string) : null)),
  parseOptionalPositiveInt: vi.fn(() => null),
}))

import { POST } from './route'

const pedir = (cuerpo: Record<string, unknown>) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4, ...cuerpo }) }), {
    params: Promise.resolve({ id: '9' }),
  })
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9, teacher_program_id: 31, status: 'open' })
  bloqueoIndividual.mockResolvedValue(null)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31 }]
    return []
  })
})

describe('POST assignments (AS2) · con destinatarios', () => {
  it('un arreglo vacío: 400, sin crear nada', async () => {
    const res = await pedir({ destinatarios: [] })
    expect(res.status).toBe(400)
    expect(crearTareaParaAlumnos).not.toHaveBeenCalled()
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('con algo que no es un destinatario: 400', async () => {
    const res = await pedir({ destinatarios: [{ nombre: 'Ana' }] })
    expect(res.status).toBe(400)
    expect(crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('un alumno que no es del grupo (o de otro docente): 400', async () => {
    crearTareaParaAlumnos.mockResolvedValue({ ok: false, motivo: 'alumnoAjeno' })
    const res = await pedir({ destinatarios: [{ userId: 'otro-grupo' }] })
    expect(res.status).toBe(400)
    expect(crearTareaParaAlumnos).toHaveBeenCalledWith('docente', 9, expect.objectContaining({ teacherQuizId: 4 }), [{ userId: 'otro-grupo' }])
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('con destinatarios válidos: crea la tarea para ellos y no hace el upsert del grupo', async () => {
    crearTareaParaAlumnos.mockResolvedValue({ ok: true, assignmentId: 77 })
    const res = await pedir({ destinatarios: [{ userId: 'a' }, { invitacionId: 3 }] })
    expect(res.status).toBe(200)
    expect((await res.json()).assignment.id).toBe(77)
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('el plan Aula no manda a alumnos sueltos: devuelve el bloqueo', async () => {
    bloqueoIndividual.mockResolvedValue(new Response(JSON.stringify({ error: 'plan' }), { status: 402 }))
    const res = await pedir({ destinatarios: [{ userId: 'a' }] })
    expect(res.status).toBe(402)
    expect(crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('el cuestionario ya asignado en el grupo: 409', async () => {
    crearTareaParaAlumnos.mockResolvedValue({ ok: false, motivo: 'yaAsignada' })
    expect((await pedir({ destinatarios: [{ userId: 'a' }] })).status).toBe(409)
  })

  it('un cuestionario ajeno al docente: 403 antes de crear nada', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
      return []
    })
    expect((await pedir({ destinatarios: [{ userId: 'a' }] })).status).toBe(403)
    expect(crearTareaParaAlumnos).not.toHaveBeenCalled()
  })

  it('sin destinatarios: igual que siempre (upsert del grupo)', async () => {
    expect((await pedir({})).status).toBe(200)
    expect(crearTareaParaAlumnos).not.toHaveBeenCalled()
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(true)
  })
})
