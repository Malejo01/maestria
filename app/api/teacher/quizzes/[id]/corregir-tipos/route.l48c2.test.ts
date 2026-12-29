import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48 (J2): la corrección se anota a la materia solo si las preguntas son las guardadas. */
const { sqlMock, bloqueo, guard, delCurso } = vi.hoisted(() => ({ sqlMock: vi.fn(), bloqueo: vi.fn(), guard: vi.fn(), delCurso: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: bloqueo }))
vi.mock('@/lib/plan-del-curso-server', () => ({ pedidoDelCursoSinPlan: delCurso, cursosSinPlan: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: guard }))
vi.mock('@/lib/area-para-generar-server', () => ({ areaDeLaMateria: async () => null }))
vi.mock('@/lib/corregir-tipos-server', () => ({ crearGenerarConGemini: () => null, proponerCorrecciones: async () => [] }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const guardada = { id: 'q1', type: 'true_false', question: '¿Es par el 2?', correctAnswer: true, topic: 't1', topicName: 'Pares' }
const pedir = (questions?: unknown[]) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify(questions ? { questions } : {}) }), { params: Promise.resolve({ id: '9' }) })
const anotada = () => guard.mock.calls[0][0].materiaId

beforeEach(() => {
  vi.clearAllMocks()
  bloqueo.mockResolvedValue(null)
  delCurso.mockResolvedValue({ subject: 'Aritmética' })
  guard.mockResolvedValue({ ok: true, finish: vi.fn(), fail: vi.fn() })
  sqlMock.mockResolvedValue([{ id: 9, questions: [guardada], subject_name: 'Aritmética', teacher_program_id: 100 }])
})

describe('POST corregir-tipos · la materia del registro', () => {
  it.each([
    ['las guardadas', undefined],
    ['las de la pantalla, sin cambios', [guardada]],
  ])('con %s se anota', async (_caso, questions) => {
    expect((await pedir(questions)).status).toBe(200)
    expect(anotada()).toBe(100)
  })

  it('con una cambiada no se anota: cuenta en el plan', async () => {
    expect((await pedir([{ ...guardada, question: '¿Es una torta?' }])).status).toBe(200)
    expect(anotada()).toBeNull()
  })

  it('con una cambiada y el plan bloqueando: se bloquea', async () => {
    bloqueo.mockResolvedValue(Response.json({ error: 'plan' }, { status: 402 }))
    expect((await pedir([{ ...guardada, question: '¿Es una torta?' }])).status).toBe(402)
    expect(guard).not.toHaveBeenCalled()
  })
})
