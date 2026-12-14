import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS272 · El nombre de un grupo tiene tope de largo (al crear y al renombrar): sin él, un nombre de megabytes llegaba a la base y a cada pantalla que lo lista. */
const escrituras = vi.hoisted(() => ({ n: 0 }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'docente-1', email: 'd@x.invalid' })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaCrearGrupo: vi.fn(), bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/classrooms-server', () => ({
  createUniqueJoinCode: vi.fn(async () => 'ABC234'),
  getOwnedClassroom: vi.fn(async () => ({ id: 5, name: '3.º A', status: 'open', join_code: 'ABC234', teacher_program_id: 3 })),
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray) => {
    const t = partes.join('?')
    if (/INSERT|UPDATE/.test(t)) escrituras.n += 1
    if (t.includes('FROM teacher_programs')) return [{ id: 3, subject_name: 'Física', nivel: 'secundario', grado: '3' }]
    return [{ id: 5, teacher_program_id: 3, name: 'x', join_code: 'ABC234', status: 'open', created_at: new Date() }]
  }),
}))

import { POST } from './route'
import { PATCH } from './[id]/route'

const json = (o: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) })
const LARGO = 'a'.repeat(121)

beforeEach(() => {
  escrituras.n = 0
})

describe('el nombre del grupo tiene tope', () => {
  it('crear: uno de 121 caracteres da 400 y no escribe', async () => {
    const res = await POST(new Request('http://x/api/teacher/classrooms', json({ teacherProgramId: 3, name: LARGO })))
    expect(res.status).toBe(400)
    expect(escrituras.n).toBe(0)
  })

  it('crear: uno de 120 pasa', async () => {
    const res = await POST(new Request('http://x/api/teacher/classrooms', json({ teacherProgramId: 3, name: 'a'.repeat(120) })))
    expect(res.status).not.toBe(400)
  })

  it('renombrar: uno de 121 caracteres da 400 y no escribe', async () => {
    const res = await PATCH(new Request('http://x/api/teacher/classrooms/5', { ...json({ name: LARGO }), method: 'PATCH' }), { params: Promise.resolve({ id: '5' }) })
    expect(res.status).toBe(400)
    expect(escrituras.n).toBe(0)
  })

  it('renombrar: uno normal pasa', async () => {
    const res = await PATCH(new Request('http://x/api/teacher/classrooms/5', { ...json({ name: '3.º B turno tarde' }), method: 'PATCH' }), { params: Promise.resolve({ id: '5' }) })
    expect(res.status).toBe(200)
  })
})
