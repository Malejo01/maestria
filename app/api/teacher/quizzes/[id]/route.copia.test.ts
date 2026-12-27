import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, estado, getViewer, getTeacherViewer } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  estado: { fallaElNombre: false, marcadas: [] as { title: string }[] },
  getViewer: vi.fn(),
  getTeacherViewer: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer, getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: async () => ({ assignments: [], totalAttempts: 0, totalStudents: 0, requiresDecision: false }) }))

import { PATCH } from './route'

const params = { params: Promise.resolve({ id: '5' }) }
const existente = { id: 5, user_id: 'doc', teacher_program_id: 1, title: 'T', subject_name: 'M', mode: 'teorico', status: 'saved', selected_topics: [], question_count: 1, questions: [{ id: 'q1' }], pedagogy_context: null }
const renombres = () => sqlMock.mock.calls.filter(([p]) => (p as TemplateStringsArray).join('?').includes('SET title = ')).map(([, ...valores]) => valores)

beforeEach(() => {
  vi.clearAllMocks()
  estado.fallaElNombre = false
  estado.marcadas = []
  getViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com', isGuest: false })
  getTeacherViewer.mockResolvedValue({ id: 'doc', email: 'd@x.com' })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('SET title = ') && estado.fallaElNombre) throw new Error('sin conexión')
    if (q.includes('SET tipo = o.tipo')) return [{ tipo: 'tarea', diagnostico_id: null }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 6 }]
    if (q.includes('information_schema.columns')) return [{ marca: false }]
    if (q.includes('title LIKE')) return estado.marcadas
    if (q.includes('FROM teacher_quizzes')) return [existente]
    return []
  })
})

const copiar = (extra: Record<string, unknown> = {}) =>
  PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify({ questions: [{ id: 'q1' }], strategy: 'copy', ...extra }) }), params)

describe('EQC12.2 · al guardar como copia, el original se distingue', () => {
  it('pasa a llamarse «(versión anterior)» y la respuesta lo dice', async () => {
    const res = await copiar()
    expect((await res.json()).original).toEqual({ id: 5, title: 'T (versión anterior)' })
    expect(renombres()).toEqual([['T (versión anterior)', 5, 'doc']])
  })

  it('EQC15.2 · si ya hay una «(versión anterior)», la que sigue lleva número', async () => {
    estado.marcadas = [{ title: 'T (versión anterior)' }]
    await copiar()
    expect(renombres()).toEqual([['T (versión anterior 2)', 5, 'doc']])
  })

  it('con otro nombre en la nueva, el original queda como está', async () => {
    const res = await copiar({ title: 'Otra' })
    expect((await res.json()).original).toBeUndefined()
    expect(renombres()).toEqual([])
  })

  it('si no se puede renombrar, la copia queda igual', async () => {
    estado.fallaElNombre = true
    const res = await copiar()
    expect(res.status).toBe(200)
    expect((await res.json()).original).toBeUndefined()
  })
})

describe('EQD1.4 · la copia de un diagnóstico nace como diagnóstico', () => {
  const pasos = () =>
    sqlMock.mock.calls
      .map(([p]) => (p as TemplateStringsArray).join('?'))
      .flatMap((q) => (q.includes('SET tipo = o.tipo') ? ['tipo'] : q.includes('UPDATE classroom_assignments') ? ['asignaciones'] : []))

  it('toma el tipo antes de recibir las asignaciones', async () => {
    await copiar()
    expect(pasos()).toEqual(['tipo', 'asignaciones'])
  })

  it('si el tipo no se puede copiar, las asignaciones no se mueven', async () => {
    const base = sqlMock.getMockImplementation()!
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      if (partes.join('?').includes('SET tipo = o.tipo')) throw new Error('sin conexión')
      return base(partes, ...valores)
    })
    expect((await copiar()).status).toBe(500)
    expect(pasos()).toEqual(['tipo'])
  })
})
