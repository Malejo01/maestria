import { NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L59 (K11) · Con el plan vencido, mandar una tarea ya guardada se frena en el servidor (también a alumnos sueltos). */
const h = vi.hoisted(() => ({ sqlMock: vi.fn(), bloqueoParaMandar: vi.fn(), crearTarea: vi.fn(), aprobarPractica: vi.fn(), aprobarYAsignar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: h.sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'docente', email: 'd@example.com' })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom: vi.fn(async () => ({ id: 9, teacher_program_id: 31, status: 'active' })), getClassroomAssignments: vi.fn(async () => []), parseOptionalDate: vi.fn(() => null), parseOptionalPositiveInt: vi.fn(() => null) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaMandar: h.bloqueoParaMandar, bloqueoIndividual: vi.fn(async () => null) }))
vi.mock('@/lib/destinatarios-server', () => ({ crearTareaParaAlumnos: h.crearTarea }))
vi.mock('@/lib/reparto-practica-server', () => ({ aprobarPractica: h.aprobarPractica, leerReparto: vi.fn(async () => ({ classroomId: 9 })) }))
vi.mock('@/lib/diagnostico-server', () => ({ aprobarYAsignar: h.aprobarYAsignar, leerDiagnostico: vi.fn(async () => ({ classroomId: 9 })) }))

import { POST as aprobarDiagnostico } from '@/app/api/teacher/diagnosticos/[id]/aprobar/route'
import { POST as aprobarPractica } from '@/app/api/teacher/grupos/[id]/reparto/[repartoId]/aprobar/route'
import { POST as mandar } from './route'

const pedido = (cuerpo: object) => new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  h.sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('FROM teacher_programs') ? [{ subject_name: 'Física', units: [{ id: 'u1' }] }] : []))
  h.bloqueoParaMandar.mockImplementation(async () => NextResponse.json({ motivo: 'vencido' }, { status: 402 }))
})

describe('K11 · vencido no manda', () => {
  it.each([
    ['al grupo', { teacherQuizId: 4 }],
    ['a alumnos sueltos', { teacherQuizId: 4, destinatarios: [{ userId: 'a' }] }],
  ])('%s: 402 sin escribir nada', async (_caso, cuerpo) => {
    const res = await mandar(pedido(cuerpo), { params: Promise.resolve({ id: '9' }) })
    expect(res.status).toBe(402)
    expect(h.bloqueoParaMandar).toHaveBeenCalledWith('docente', 'd@example.com', { grupoId: 9 })
    expect(h.crearTarea).not.toHaveBeenCalled()
    expect(h.sqlMock.mock.calls.some(([p]) => (p as TemplateStringsArray).join('?').includes('INSERT'))).toBe(false)
  })
  it('aprobar la práctica del reparto: 402 sin mandarla', async () => {
    const res = await aprobarPractica(pedido({ practicaId: 1 }), { params: Promise.resolve({ id: '9', repartoId: '3' }) })
    expect(res.status).toBe(402)
    expect(h.aprobarPractica).not.toHaveBeenCalled()
  })
  it('aprobar el diagnóstico: 402 sin asignarlo', async () => {
    const res = await aprobarDiagnostico(pedido({ quizId: 4 }), { params: Promise.resolve({ id: '3' }) })
    expect(res.status).toBe(402)
    expect(h.aprobarYAsignar).not.toHaveBeenCalled()
  })
})
