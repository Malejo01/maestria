import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQB14.3 (decisión 17): mandar desde la ficha una tarea que ya va a algunos alumnos. La ruta con `crearTareaParaAlumnos` de verdad. */
const { sqlMock, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getTeacherViewer: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: vi.fn(async () => null) }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/borrador-docente-server', () => ({ frenoPorBorrador: vi.fn(async () => null), cuestionarioEsBorrador: vi.fn(async () => false) }))
vi.mock('@/lib/invitaciones-pendientes-server', () => ({ pendientesDelGrupo: vi.fn(async () => []) }))
vi.mock('@/lib/classrooms-server', () => ({
  getOwnedClassroom: vi.fn(async () => ({ id: 9, teacher_program_id: 31, status: 'open' })),
  getClassroomAssignments: vi.fn(async () => []),
  parseOptionalDate: vi.fn((v: unknown) => (v ? new Date(v as string) : undefined)),
  parseOptionalPositiveInt: vi.fn((v: unknown) => (v ? Number(v) : undefined)),
}))

import { POST } from './route'
import { olvidarLa052 } from '@/lib/destinatarios-server'

/** La asignación que ya existe, y su lista (un Set: como el índice único de la 052). */
let paraVarios: boolean
let lista: Set<string>
let consultas: string[]

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa052()
  paraVarios = true
  lista = new Set(['julieta'])
  consultas = []
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?').replace(/\s+/g, ' ')
    consultas.push(q)
    if (q.includes('to_regclass')) return [{ tabla: 'classroom_assignment_alumnos', marca: true }]
    if (q.includes('FROM classrooms c JOIN')) return [{ teacher_program_id: 31, units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Lengua', units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31, status: 'saved' }]
    if (q.includes('FROM classroom_members')) return (valores[1] as string[]).filter((id) => id !== 'ajeno').map((user_id) => ({ user_id }))
    if (q.includes('SELECT a.id, a.para_varios')) return [{ id: 50, para_varios: paraVarios }]
    if (q.includes('INSERT INTO classroom_assignment_alumnos') && !q.includes('WITH nueva')) {
      expect(q).toContain('ON CONFLICT DO NOTHING')
      expect(valores[0]).toBe(50)
      for (const id of valores[1] as string[]) lista.add(id)
    }
    return []
  })
})

const mandar = (userId: string, extra: Record<string, unknown> = {}) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4, destinatarios: [{ userId }], ...extra }) }), {
    params: Promise.resolve({ id: '9' }),
  })
const creoAsignacion = () => consultas.some((q) => q.includes('INSERT INTO classroom_assignments ') || q.includes('DELETE'))

describe('POST assignments · la tarea ya está asignada', () => {
  it('a algunos alumnos: suma a este, sin crear ni retirar nada, y el otro la conserva', async () => {
    const res = await mandar('clara')
    expect(res.status).toBe(200)
    expect((await res.json()).assignment.id).toBe(50)
    expect([...lista].sort()).toEqual(['clara', 'julieta'])
    expect(creoAsignacion()).toBe(false)
  })

  it('mandarla dos veces no duplica el destinatario', async () => {
    await mandar('clara')
    expect((await mandar('clara')).status).toBe(200)
    expect([...lista].sort()).toEqual(['clara', 'julieta'])
  })

  it('un alumno que no es del grupo: 400 y la lista no cambia', async () => {
    expect((await mandar('ajeno')).status).toBe(400)
    expect([...lista]).toEqual(['julieta'])
  })

  it('a todo el grupo: 409 y no toca nada', async () => {
    paraVarios = false
    expect((await mandar('clara')).status).toBe(409)
    expect([...lista]).toEqual(['julieta'])
    expect(creoAsignacion()).toBe(false)
  })

  it('con fechas o intentos propios no se suma en silencio: 409', async () => {
    expect((await mandar('clara', { dueAt: '2027-01-05T00:00:00Z' })).status).toBe(409)
    expect((await mandar('clara', { maxAttempts: 2 })).status).toBe(409)
    expect([...lista]).toEqual(['julieta'])
  })
})
