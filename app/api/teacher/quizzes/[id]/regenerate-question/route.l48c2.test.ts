import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48 (J2): rehacer anota la materia del instituto solo sin nota de la docente, y con los datos del programa. */
const { sqlMock, generateQuiz, guard } = vi.hoisted(() => ({ sqlMock: vi.fn(), generateQuiz: vi.fn(), guard: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: async () => null }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: async () => [{ id: 1, programaId: 5 }] }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: async () => null }))
vi.mock('@/lib/valoraciones-server', () => ({ preguntasAEvitar: async () => [] }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: guard }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz }))
vi.mock('@/lib/verificar-pregunta', () => ({ verificarPregunta: async () => ({ estado: 'ok' }) }))
vi.mock('@/lib/ai-usage', () => ({ sumUsage: () => undefined, registrarLlamadaDeVerificador: vi.fn(async () => {}) }))
vi.mock('@/lib/modelos-ia', () => ({ verificadorApagado: () => true, modeloPara: () => ({ modelo: {} }), idModeloPara: () => 'm' }))

import { POST } from './route'

let materiaDelCurso = 18
const pedir = (extra: Record<string, unknown> = {}) =>
  POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ questionIndex: 0, ...extra }) }), { params: Promise.resolve({ id: '5' }) })
const anotada = () => guard.mock.calls[0][0].materiaId
const params = () => generateQuiz.mock.calls[0][0]

beforeEach(() => {
  vi.clearAllMocks()
  materiaDelCurso = 18
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2099-01-01')
  guard.mockResolvedValue({ ok: true, finish: vi.fn(), fail: vi.fn() })
  generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1', type: 'true_false', question: 'Otra', correctAnswer: true, explanation: 'x' }] })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    const unidades = [{ id: 'u1', title: 'Planificación', topics: [{ id: 't1', name: 'Secuencias' }] }]
    if (q.includes('programa_compartido_id = ANY')) return [{ materia_id: materiaDelCurso, grupo_id: null }]
    if (q.includes('FROM teacher_quizzes'))
      return [{ id: 5, teacher_program_id: 18, subject_name: 'Cocina', mode: 'practico', pedagogy_context: 'Escribí sobre tortas.', questions: [{ id: 'q1', type: 'true_false', question: 'x', topic: 't1', topicName: 'Secuencias', correctAnswer: false, explanation: 'x' }] }]
    if (q.includes('SELECT subject_name')) return [{ subject_name: 'Didáctica', units: unidades, nivel: 'Superior', grado: '2do', pedagogy_profile: {} }]
    if (q.includes('FROM teacher_programs')) return [{ id: 18, units: unidades, nivel: 'Superior', grado: '2do', pedagogy_profile: {} }]
    return []
  })
})

describe('regenerate-question · qué se anota', () => {
  it('materia del instituto sin nota: se anota, con la materia guardada y sin el texto libre', async () => {
    expect((await pedir()).status).toBe(200)
    expect(anotada()).toBe(18)
    expect(params().subject).toBe('Didáctica')
    expect(JSON.stringify(params())).not.toMatch(/tortas|Cocina/i)
  })

  it.each([[{ rejectionNote: 'Escribí sobre tortas.' }], [{ convertirA: 'multiple_choice' }]])('con nota (%j): no se anota, y la nota llega como antes', async (extra) => {
    expect((await pedir(extra)).status).toBe(200)
    expect(anotada()).toBeNull()
    expect(params().rejectionNote).toBeTruthy()
  })

  it('materia personal: se anota también con nota', async () => {
    materiaDelCurso = 99
    await pedir({ rejectionNote: 'más fácil' })
    expect(anotada()).toBe(18)
  })
})
