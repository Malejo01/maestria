import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { BORRADOR } from '@/lib/textos'
import { POST } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: true }]
    if (q.includes("->> 'borrador'")) return [{ borrador: 'true' }]
    if (q.includes('FROM teacher_quizzes WHERE id')) return [{ id: 5, teacher_program_id: 1, title: 'T', questions: [{ id: 'q', question: 'x' }] }]
    return []
  })
})

describe('POST duplicar · AM5', () => {
  it('un borrador no se duplica: 409 y no inserta', async () => {
    const res = await POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id: '5' }) })
    expect(res.status).toBe(409)
    expect((await res.json()).error).toBe(BORRADOR.noSePuede)
    expect(sqlMock.mock.calls.some(([p]) => (p as TemplateStringsArray).join('?').includes('INSERT INTO teacher_quizzes'))).toBe(false)
  })
})
