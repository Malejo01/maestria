import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC12.1 · Un «Hasta» que ya pasó no se guarda, salvo que sea el que la tarea ya tenía; «Cerrar tarea» sigue cerrando. */
const m = vi.hoisted(() => ({ dueGuardado: null as string | null, escrituras: [] as { q: string; v: unknown[] }[] }))

vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?').replace(/\s+/g, ' ')
    if (q.includes('FROM teacher_programs')) return [{ subject_name: 'Física', units: [{ id: 'u' }] }]
    if (q.includes('FROM teacher_quizzes')) return [{ id: 4, teacher_program_id: 31, status: 'saved', tipo: 'tarea' }]
    if (/^ ?(UPDATE|INSERT)/.test(q)) {
      m.escrituras.push({ q, v })
      return [{ id: 50 }]
    }
    if (q.includes('FROM classroom_assignments')) return [{ id: 50, opens_at: null, due_at: m.dueGuardado, max_attempts: null, para_varios: null }]
    return []
  }),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente', email: 'd@x.com' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/borrador-docente-server', () => ({ frenoPorBorrador: async () => null }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/classrooms-server', async (original) => ({
  ...(await original<typeof import('@/lib/classrooms-server')>()),
  getOwnedClassroom: async () => ({ id: 9, teacher_program_id: 31, status: 'open' }),
  getClassroomAssignments: async () => [],
}))

import { POST } from './route'
import { PATCH } from './[assignmentId]/route'
import { FECHA_DE_LA_TAREA } from '@/lib/textos'

const dias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const post = (cuerpo: object) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ teacherQuizId: 4, ...cuerpo }) }), { params: Promise.resolve({ id: '9' }) })
const patch = (cuerpo: object) =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '9', assignmentId: '50' }) })
const rechaza = async (res: Response) => {
  expect(res.status).toBe(400)
  expect((await res.json()).error).toBe(FECHA_DE_LA_TAREA.yaPaso)
  expect(m.escrituras).toEqual([])
}

beforeEach(() => {
  m.dueGuardado = null
  m.escrituras = []
})

describe.each([['POST', post], ['PATCH', patch]])('EQC12.1 · %s', (_nombre, pedir) => {
  it('con un «Hasta» de ayer no escribe nada', async () => rechaza(await pedir({ dueAt: dias(-1) })))
  it('el que la tarea ya tenía puede volver', async () => {
    m.dueGuardado = dias(-3)
    expect((await pedir({ dueAt: m.dueGuardado })).status).toBeLessThan(300)
    expect(m.escrituras.length).toBeGreaterThan(0)
  })
  it('una futura y sin fecha, como siempre', async () => {
    expect((await pedir({ dueAt: dias(2) })).status).toBeLessThan(300)
    expect((await pedir({ dueAt: null })).status).toBeLessThan(300)
  })
})

describe('EQC12.1 · PATCH', () => {
  it('a una vencida se le puede cambiar otra cosa', async () => {
    m.dueGuardado = dias(-3)
    expect((await patch({ maxAttempts: 2 })).status).toBe(200)
  })
  it('«Cerrar tarea» cierra con la hora del servidor, aunque el reloj de la docente esté atrasado', async () => {
    const antes = Date.now()
    expect((await patch({ dueAt: dias(-1), cerrar: true })).status).toBe(200)
    const escrita = m.escrituras[0].v[1] as Date
    expect(Math.abs(escrita.getTime() - antes)).toBeLessThan(5_000)
  })
})
