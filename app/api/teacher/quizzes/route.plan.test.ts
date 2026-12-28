import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L40-c · Con el plan vencido solo se guarda en las materias de un curso del instituto. */
const { sqlMock, cursos } = vi.hoisted(() => ({ sqlMock: vi.fn(), cursos: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'doc', email: 'd@x.com', isGuest: false }), getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: cursos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

let vence = '2020-01-01T00:00:00Z'
const guardar = (teacherProgramId: number) =>
  POST(
    new Request('http://x', {
      method: 'POST',
      body: JSON.stringify({ teacherProgramId, title: 'T', subjectName: 'S', mode: 'teorico', selectedTopics: [{ id: 't', name: 'Tema' }], questions: [{ id: 'q1', type: 'true_false', question: 'x', correctAnswer: true }] }),
    }),
  )
const inserto = () => sqlMock.mock.calls.some(([p]) => (p as TemplateStringsArray).join('?').includes('INSERT INTO teacher_quizzes'))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2099-01-01')
  vi.stubEnv('ADMIN_EMAILS', '')
  vence = '2020-01-01T00:00:00Z'
  cursos.mockResolvedValue([{ id: 1, programaId: 5 }])
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('programa_compartido_id = ANY')) return [{ materia_id: 100, grupo_id: null }]
    if (q.includes('FROM users')) return [{ plan_nivel: 1, plan_vence_el: vence, prueba_iniciada_el: null }]
    if (q.includes('FROM classroom_members')) return [1, 2, 3].map((n) => ({ user_id: `a${n}`, display_name: 'x', grupo_id: 20 + n, materia_id: 200, joined_at: '2026-01-01' }))
    if (q.includes('FROM teacher_programs')) return [{ id: 1 }]
    if (q.includes('INSERT INTO teacher_quizzes')) return [{ id: 77 }]
    return []
  })
})

describe('POST /api/teacher/quizzes · con el plan vencido', () => {
  it('en una materia propia: 402 y no escribe', async () => {
    expect((await guardar(200)).status).toBe(402)
    expect(inserto()).toBe(false)
  })

  it('en la materia del curso del instituto: guarda', async () => {
    expect((await guardar(100)).status).toBe(200)
    expect(inserto()).toBe(true)
  })

  it('sin un curso del instituto, la vencida guarda como antes', async () => {
    cursos.mockResolvedValue([])
    expect((await guardar(200)).status).toBe(200)
    expect(inserto()).toBe(true)
  })

  it('con el plan al día guarda donde siempre', async () => {
    vence = '2099-01-01T00:00:00Z'
    expect((await guardar(200)).status).toBe(200)
  })
})
