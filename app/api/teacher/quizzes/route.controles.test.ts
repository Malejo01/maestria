import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS404 · El título de un cuestionario (al crearlo y al editarlo) no admite caracteres de control ni valores que no son texto. */
const { sqlMock, getViewer, getTeacherViewer } = vi.hoisted(() => ({ sqlMock: vi.fn(), getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))
vi.mock('@/lib/borrador-docente-server', () => ({
  cuestionarioEsBorrador: async () => false,
  frenoPorBorrador: async () => null,
  marcarBorrador: async () => 'hecho',
}))

import { POST } from './route'
import { PATCH } from './[id]/route'

const pregunta = { id: 'q1', type: 'true_false', question: 'x', correctAnswer: true }
const cuerpo = { teacherProgramId: 3, title: 'Cuestionario', subjectName: 'Física', mode: 'teorico', selectedTopics: [{ id: 't', name: 'Tema' }], questions: [pregunta] }
const guardar = (extra: Record<string, unknown> = {}) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ ...cuerpo, ...extra }) }))
const editar = (c: Record<string, unknown>) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(c) }), { params: Promise.resolve({ id: '5' }) })
const escritas = () => sqlMock.mock.calls.filter(([p]) => /INSERT INTO teacher_quizzes|UPDATE teacher_quizzes/.test((p as TemplateStringsArray).join('?')))
const existente = { id: 5, user_id: 'doc', teacher_program_id: 3, title: 'Título', subject_name: 'Física', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [pregunta], pedagogy_context: null }

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return [{ id: 3 }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 77 }]
    if (q.includes('SELECT id, user_id')) return [existente]
    if (q.includes('UPDATE teacher_quizzes')) return [existente]
    return []
  })
})

describe('LS404 · título del cuestionario', () => {
  it('crear: un carácter de control o una materia que no es texto da 400 y no inserta', async () => {
    for (const extra of [{ title: 'Ti\u0000tulo' }, { title: 'Ti\ntulo' }, { title: 'Ti\u007Ftulo' }, { title: { a: 1 } }, { subjectName: 'Fí\u0000sica' }]) {
      expect((await guardar(extra)).status).toBe(400)
    }
    expect(escritas()).toHaveLength(0)
  })
  it('crear: el contexto pedagógico enorme o con controles no se guarda tal cual', async () => {
    expect((await guardar({ pedagogyContext: 'a'.repeat(20_001) })).status).toBe(400)
    expect((await guardar({ pedagogyContext: 'a\u0000b' })).status).toBe(400)
    expect(escritas()).toHaveLength(0)
  })
  it('crear: un título normal, con tildes y emoji, pasa', async () => {
    expect((await guardar({ title: 'Diagnóstico — unidad 2 😀' })).status).toBe(200)
  })
  it('editar: un título nuevo con controles da 400 y no escribe', async () => {
    expect((await editar({ title: 'Ti\u0000tulo' })).status).toBe(400)
    expect(escritas()).toHaveLength(0)
  })
  it('editar: un título viejo con controles puede reenviarse igual (el autoguardado no se rompe)', async () => {
    const viejo = 'Viejo\u0007título'
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('SELECT id, user_id')) return [{ ...existente, title: viejo }]
      if (q.includes('UPDATE teacher_quizzes')) return [{ ...existente, title: viejo }]
      return []
    })
    expect((await editar({ title: viejo })).status).toBe(200)
  })
  it('editar: un título normal pasa', async () => {
    expect((await editar({ title: 'Otro título' })).status).toBe(200)
  })
})
