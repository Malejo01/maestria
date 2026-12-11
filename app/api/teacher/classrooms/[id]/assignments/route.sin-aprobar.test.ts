import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getTeacherViewer, getOwnedClassroom, estado } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  estado: { status: 'pending_share' as string },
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
import { BORRADOR, REVISA_Y_APROBA } from '@/lib/textos'
import { CODIGO_SIN_APROBAR } from '@/lib/revisa-y-aproba'
import { POST } from './route'

const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const pedir = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4 }) }), { params: Promise.resolve({ id: '9' }) })

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  estado.status = 'pending_share'
  getTeacherViewer.mockResolvedValue({ id: 'docente', email: 'd@example.com' })
  getOwnedClassroom.mockResolvedValue({ id: 9, teacher_program_id: 31, status: 'active' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: true }]
    if (q.includes("->> 'borrador'")) return [{ borrador: 'false' }]
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31, status: estado.status }]
    if (q.includes('INSERT INTO classroom_assignments')) return [{ id: 50 }]
    return []
  })
})

describe('POST assignments · LS229c: una tarea sin aprobar no se asigna (AC2 en el servidor)', () => {
  it('pending_share: 409 con el texto y el código, sin asignar nada y sin pasarla a «saved»', async () => {
    const res = await pedir()
    expect(res.status).toBe(409)
    const cuerpo = await res.json()
    expect(cuerpo.error).toBe(REVISA_Y_APROBA.noSeManda)
    expect(cuerpo.codigo).toBe(CODIGO_SIN_APROBAR)
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
    expect(textos().some((q) => q.includes('UPDATE teacher_quizzes'))).toBe(false)
  })

  it('saved: se asigna y no hay UPDATE del estado (ya no pasa de pending_share a saved al asignar)', async () => {
    estado.status = 'saved'
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(true)
    expect(textos().some((q) => q.includes('UPDATE teacher_quizzes'))).toBe(false)
  })

  it('el borrador sigue dando su 409 propio, antes que el de sin aprobar', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('information_schema.columns')) return [{ marca: true }]
      if (q.includes("->> 'borrador'")) return [{ borrador: 'true' }]
      if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31, status: 'pending_share' }]
      return []
    })
    const res = await pedir()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(BORRADOR.noSePuede)
  })
})

describe('POST assignments · LS229d: el cuestionario de otro docente no revela si está sin aprobar', () => {
  /** La consulta del cuestionario filtra por dueño (`AND user_id = ...`): sólo devuelve la fila si el que pregunta es el dueño. */
  const cuestionarioDeOtro = (status: string) =>
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('information_schema.columns')) return [{ marca: true }]
      if (q.includes("->> 'borrador'")) return [{ borrador: 'false' }]
      if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u1' }] }]
      if (q.includes('FROM teacher_quizzes')) return valores.includes('otro-docente') ? [{ id: 4, teacher_program_id: 31, status }] : []
      if (q.includes('INSERT INTO classroom_assignments')) return [{ id: 50 }]
      return []
    })

  it('pending_share de otro: el 403 de siempre, sin «sin_aprobar» ni el texto de «Revisá y aprobá»', async () => {
    cuestionarioDeOtro('pending_share')
    const res = await pedir()
    expect(res.status).toBe(403)
    const cuerpo = await res.json()
    expect(cuerpo).toEqual({ error: 'El cuestionario no pertenece a este docente' })
    expect(JSON.stringify(cuerpo)).not.toContain(CODIGO_SIN_APROBAR)
    expect(JSON.stringify(cuerpo)).not.toContain(REVISA_Y_APROBA.noSeManda)
    expect(textos().some((q) => q.includes('INSERT INTO classroom_assignments'))).toBe(false)
  })

  it('el 403 es idéntico con el cuestionario de otro aprobado o sin aprobar: no se distingue uno del otro', async () => {
    cuestionarioDeOtro('pending_share')
    const sin = await pedir()
    cuestionarioDeOtro('saved')
    const con = await pedir()
    expect(sin.status).toBe(403)
    expect(con.status).toBe(403)
    expect(await sin.json()).toEqual(await con.json())
  })
})
