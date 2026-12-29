import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L40-c · Con el plan vencido, rehacer una pregunta del curso usa la materia, los temas y el nivel GUARDADOS en la materia. */
const { sqlMock, generateQuiz, bloqueo, cursos } = vi.hoisted(() => ({ sqlMock: vi.fn(), generateQuiz: vi.fn(), bloqueo: vi.fn(), cursos: vi.fn() }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: bloqueo }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cursosDeLaDocente: cursos }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: async () => null }))
vi.mock('@/lib/valoraciones-server', () => ({ preguntasAEvitar: async () => [] }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: async () => ({ ok: true, finish: vi.fn(), fail: vi.fn() }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz }))
vi.mock('@/lib/verificar-pregunta', () => ({ verificarPregunta: async () => ({ estado: 'ok' }) }))
vi.mock('@/lib/ai-usage', () => ({ sumUsage: () => undefined, registrarLlamadaDeVerificador: vi.fn(async () => {}) }))
vi.mock('@/lib/modelos-ia', () => ({ verificadorApagado: () => true, modeloPara: () => ({ modelo: {} }), idModeloPara: () => 'm' }))

import { POST } from './route'

let tema = { topic: 't1', topicName: 'Secuencias' }
let materiaDelCuestionario = 100
const rehacer = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ questionIndex: 0, rejectionNote: 'hablá de tortas' }) }), { params: Promise.resolve({ id: '5' }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2099-01-01')
  tema = { topic: 't1', topicName: 'Secuencias' }
  materiaDelCuestionario = 100
  bloqueo.mockResolvedValue(Response.json({ error: 'plan' }, { status: 402 }))
  cursos.mockResolvedValue([{ id: 1, programaId: 5 }])
  generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1', type: 'true_false', question: 'Otra', correctAnswer: true, explanation: 'x' }] })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('programa_compartido_id = ANY')) return [{ materia_id: 100, grupo_id: null }]
    if (q.includes('FROM teacher_quizzes'))
      return [{ id: 5, teacher_program_id: materiaDelCuestionario, subject_name: 'Cocina casera', mode: 'teorico', pedagogy_context: 'Escribí sobre tortas.', questions: [{ id: 'q1', type: 'true_false', question: 'x', ...tema, correctAnswer: false, explanation: 'x' }] }]
    if (q.includes('FROM teacher_programs'))
      return [{ id: 100, subject_name: 'Didáctica', units: [{ id: 'u1', title: 'Planificación', topics: [{ id: 't1', name: 'Secuencias' }] }], nivel: 'Superior', grado: '2do', pedagogy_profile: { degree: 'Profesorado' } }]
    return []
  })
})

describe('POST regenerate-question · curso del instituto con el plan vencido', () => {
  it('materia, temas y nivel salen de la materia guardada; lo que escribió el cliente no llega', async () => {
    expect((await rehacer()).status).toBe(200)
    const params = generateQuiz.mock.calls[0][0]
    expect(params).toMatchObject({ subject: 'Didáctica', topics: [{ id: 't1', name: 'Secuencias' }], nivel: 'Superior', grado: '2do', carrera: 'Profesorado' })
    expect(JSON.stringify(params)).not.toMatch(/Cocina|tortas/)
  })

  it('un tema fuera del programa: 402 y no genera', async () => {
    tema = { topic: 'z', topicName: 'Tortas' }
    expect((await rehacer()).status).toBe(402)
    expect(generateQuiz).not.toHaveBeenCalled()
  })

  it('una materia que no es del curso: 402', async () => {
    materiaDelCuestionario = 200
    expect((await rehacer()).status).toBe(402)
    expect(generateQuiz).not.toHaveBeenCalled()
  })

  it('con el plan al día, como siempre', async () => {
    bloqueo.mockResolvedValue(null)
    expect((await rehacer()).status).toBe(200)
    expect(generateQuiz.mock.calls[0][0].subject).toBe('Cocina casera')
  })
})
