import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, estado } = vi.hoisted(() => ({ sqlMock: vi.fn(), estado: { hayColumna: true } }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { olvidarLa058 } from '@/lib/borrador-docente-server'
import { POST } from './route'

const cuerpo = {
  teacherProgramId: 3,
  title: 'Cuestionario',
  subjectName: 'Física',
  mode: 'teorico',
  selectedTopics: [{ id: 't', name: 'Tema' }],
  questions: [{ id: 'q1', type: 'true_false', question: 'x', correctAnswer: true }],
}
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))
const guardar = (extra: Record<string, unknown> = {}) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ ...cuerpo, ...extra }) }))

beforeEach(() => {
  vi.clearAllMocks()
  olvidarLa058()
  estado.hayColumna = true
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('information_schema.columns')) return [{ marca: estado.hayColumna }]
    if (q.includes('FROM teacher_programs')) return [{ id: 3 }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 77, title: 'Cuestionario' }]
    return []
  })
})

describe('POST /api/teacher/quizzes · AM5 crear como borrador', () => {
  it('con la columna y borrador: true, queda con borrador = true', async () => {
    const res = await guardar({ borrador: true })
    expect(res.status).toBe(200)
    const llamada = sqlMock.mock.calls.find(([p]) => (p as TemplateStringsArray).join('?').includes('SET borrador'))!
    expect(llamada.slice(1)).toEqual([true, 77, 'doc'])
    expect((await res.json()).quiz.borrador).toBe('true')
  })

  it('sin la columna (válvula): se guarda como siempre y no toca borrador', async () => {
    estado.hayColumna = false
    const res = await guardar({ borrador: true })
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET borrador'))).toBe(false)
    expect((await res.json()).quiz.borrador).toBeNull()
  })

  it('sin pedir borrador: se guarda normal, aunque haya columna', async () => {
    const res = await guardar()
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET borrador'))).toBe(false)
  })
})
