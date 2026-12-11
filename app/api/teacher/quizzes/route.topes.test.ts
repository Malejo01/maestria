import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const pregunta = { id: 'q1', type: 'true_false', question: 'x', correctAnswer: true }
const cuerpo = { teacherProgramId: 3, title: 'Cuestionario', subjectName: 'Física', mode: 'teorico', selectedTopics: [{ id: 't', name: 'Tema' }], questions: [pregunta] }
const guardar = (extra: Record<string, unknown> = {}) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ ...cuerpo, ...extra }) }))
const inserciones = () => sqlMock.mock.calls.filter(([p]) => (p as TemplateStringsArray).join('?').includes('INSERT INTO teacher_quizzes'))

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return [{ id: 3 }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 77 }]
    return []
  })
})

describe('POST /api/teacher/quizzes · LS273 topes', () => {
  it('más preguntas que el tope: 400 y no inserta', async () => {
    const res = await guardar({ questions: Array.from({ length: 101 }, () => pregunta) })
    expect(res.status).toBe(400)
    expect(inserciones()).toHaveLength(0)
  })
  it('título de más de 120 caracteres: 400 y no inserta', async () => {
    const res = await guardar({ title: 'a'.repeat(121) })
    expect(res.status).toBe(400)
    expect(inserciones()).toHaveLength(0)
  })
  it('questionCount del pedido no manda: se guarda la cantidad real de preguntas', async () => {
    const res = await guardar({ questionCount: -5 })
    expect(res.status).toBe(200)
    expect(inserciones()[0].slice(1)).toContain(1)
    expect(inserciones()[0].slice(1)).not.toContain(-5)
  })
})
