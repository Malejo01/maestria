import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, estado, getViewer, getTeacherViewer } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  estado: { sinColumna: false },
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))

import { PATCH } from './route'

const params = { params: Promise.resolve({ id: '5' }) }
const existente = { id: 5, user_id: 'doc', teacher_program_id: 1, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [{ id: 'q1' }], pedagogy_context: null, tipo: 'diagnostico', diagnostico_id: '9' }
const textos = () => sqlMock.mock.calls.map(([p]) => (p as TemplateStringsArray).join('?'))

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(sqlMock, { transaction: async (consultas: Promise<unknown>[]) => Promise.all(consultas) })
  estado.sinColumna = false
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('SELECT variante')) {
      if (estado.sinColumna) throw Object.assign(new Error('no existe'), { code: '42703' })
      return []
    }
    if (q.includes('SET tipo = o.tipo')) return [{ tipo: 'diagnostico', diagnostico_id: 9 }]
    if (q.includes('nextval') || q.includes('INSERT INTO teacher_quizzes')) return [{ id: 6 }]
    if (q.includes('information_schema.columns')) return [{ marca: false }]
    if (q.includes('FROM teacher_quizzes')) return [existente]
    return []
  })
})

const copiar = () => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ questions: [{ id: 'q1' }], strategy: 'copy' }) }), params)

describe('copia de un diagnóstico hereda la variante (AQ5, 062)', () => {
  // Primero: el «sí» de la 062 se recuerda por proceso.
  it('sin la columna (42703) la copia sigue andando', async () => {
    estado.sinColumna = true
    const res = await copiar()
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET variante'))).toBe(false)
    expect((await res.json()).quiz.tipo).toBe('diagnostico')
  })
  it('copia también la variante', async () => {
    const res = await copiar()
    expect(res.status).toBe(200)
    expect(textos().some((q) => q.includes('SET variante = o.variante'))).toBe(true)
  })
})
