import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, getViewer, getTeacherViewer, estado } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
  estado: { existente: {} as Record<string, unknown> },
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))
vi.mock('@/lib/borrador-docente-server', () => ({
  cuestionarioEsBorrador: async () => false,
  frenoPorBorrador: async () => null,
  marcarBorrador: async () => 'hecho',
}))

import { PATCH } from './route'

const pregunta = { id: 'q', type: 'true_false', question: 'x', correctAnswer: true }
const base = { id: 5, user_id: 'doc', teacher_program_id: 1, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [pregunta], pedagogy_context: null }
const patch = (cuerpo: Record<string, unknown>) =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '5' }) })

beforeEach(() => {
  vi.clearAllMocks()
  estado.existente = base
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('SELECT id, user_id')) return [estado.existente]
    if (q.includes('UPDATE teacher_quizzes')) return [{ ...estado.existente }]
    return []
  })
})

describe('PATCH /api/teacher/quizzes/[id] · LS273b', () => {
  it('un autoguardado que sólo manda preguntas, sobre un título viejo de más de 120: 200', async () => {
    estado.existente = { ...base, title: 'a'.repeat(150) }
    expect((await patch({ questions: [pregunta, pregunta] })).status).toBe(200)
  })
  it('un cuestionario viejo con más de 100 preguntas que no crece: 200', async () => {
    const viejas = Array.from({ length: 120 }, () => pregunta)
    estado.existente = { ...base, question_count: 120, questions: viejas }
    expect((await patch({ questions: viejas })).status).toBe(200)
  })
  it('el mismo cuestionario viejo, si crece: 400 con código de tope', async () => {
    const viejas = Array.from({ length: 120 }, () => pregunta)
    estado.existente = { ...base, question_count: 120, questions: viejas }
    const res = await patch({ questions: [...viejas, pregunta] })
    expect(res.status).toBe(400)
    expect((await res.json()).codigo).toBe('tope')
  })
  it('un título viejo de 150 reenviado igual: 200; cambiado por otro de 150: 400', async () => {
    estado.existente = { ...base, title: 'a'.repeat(150) }
    expect((await patch({ title: 'a'.repeat(150), questions: [pregunta] })).status).toBe(200)
    expect((await patch({ title: 'b'.repeat(150), questions: [pregunta] })).status).toBe(400)
  })
  it('un título nuevo de más de 120: 400', async () => {
    expect((await patch({ title: 'a'.repeat(121) })).status).toBe(400)
  })
})
