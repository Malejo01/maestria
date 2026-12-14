import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Ronda T · A4: regenerar una pregunta usa el área del programa y la metodología del docente. */
const { sqlMock, generateQuiz, verificarPregunta, apagado } = vi.hoisted(() => ({ sqlMock: vi.fn(), generateQuiz: vi.fn(), verificarPregunta: vi.fn(), apagado: { valor: false } }))

vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'doc', email: 'd@x.com' }) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: async () => null }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: async () => null }))
vi.mock('@/lib/valoraciones-server', () => ({ preguntasAEvitar: async () => [] }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: async () => ({ ok: true, finish: vi.fn(), fail: vi.fn() }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/quiz-generation', () => ({ generateQuiz }))
vi.mock('@/lib/verificar-pregunta', () => ({ verificarPregunta }))
vi.mock('@/lib/ai-usage', () => ({ sumUsage: () => undefined, registrarLlamadaDeVerificador: vi.fn(async () => {}) }))
vi.mock('@/lib/modelos-ia', () => ({ verificadorApagado: () => apagado.valor, modeloPara: () => ({ modelo: {} }), idModeloPara: () => 'modelo-x' }))

import { PROGRAMA_PENDIENTE } from '@/lib/textos'
import { POST } from './route'

let unidades: unknown = [{ id: 'u1', title: 'Cultura', topics: [] }]

beforeEach(() => {
  vi.clearAllMocks()
  apagado.valor = false
  verificarPregunta.mockResolvedValue({ estado: 'ok' })
  unidades = [{ id: 'u1', title: 'Cultura', topics: [] }]
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_quizzes'))
      return [{
        id: 5,
        teacher_program_id: 18,
        subject_name: 'Temas de Antropología Cultural en Psicología',
        mode: 'practico',
        pedagogy_context: 'Metodología: casos de la vida cotidiana',
        questions: [{ id: 'q1', type: 'true_false', question: 'El etnocentrismo es universal.', topic: 't', topicName: 'Etnocentrismo', correctAnswer: false, explanation: 'x' }],
      }]
    if (q.includes('FROM teacher_programs')) return [{ id: 18, units: unidades, nivel: 'Superior', grado: '1er Año', pedagogy_profile: { degree: 'Psicología' } }]
    return []
  })
  generateQuiz.mockResolvedValue({ ok: true, questions: [{ id: 'q1', type: 'true_false', question: 'Otra', correctAnswer: true, explanation: 'x' }] })
})

describe('POST regenerate-question — LS289 tope de entrada', () => {
  it('la nota del docente llega al prompt con tope de 1000 caracteres', async () => {
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ questionIndex: 0, rejectionNote: 'n'.repeat(50_000) }) }), { params: Promise.resolve({ id: '5' }) })
    expect(res.status).toBe(200)
    expect(String(generateQuiz.mock.calls[0][0].rejectionNote).length).toBeLessThanOrEqual(1000)
  })
})

describe('POST regenerate-question — Ronda T · A4', () => {
  it('genera con el programa (de donde sale el área) y con la metodología como preferencias', async () => {
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ questionIndex: 0 }) }), { params: Promise.resolve({ id: '5' }) })
    expect(res.status).toBe(200)
    const params = generateQuiz.mock.calls[0][0]
    expect(params.teacherProgramId).toBe(18)
    expect(params.pedagogyContext).toContain('casos de la vida cotidiana')
  })

  it('AE3: con el programa sin unidades da 400 { question: null, error } y no genera', async () => {
    unidades = []
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ questionIndex: 0 }) }), { params: Promise.resolve({ id: '5' }) })
    expect(res.status).toBe(400)
    const cuerpo = await res.json()
    expect(cuerpo.question).toBeNull()
    expect(cuerpo.error).toBe(PROGRAMA_PENDIENTE.bloqueo.generar('Temas de Antropología Cultural en Psicología'))
    expect(generateQuiz).not.toHaveBeenCalled()
  })
})

describe('POST regenerate-question — LS3 verificador de claves', () => {
  const pedir = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ questionIndex: 0 }) }), { params: Promise.resolve({ id: '5' }) })

  it('ok: devuelve la pregunta sin marca', async () => {
    const res = await pedir()
    expect(res.status).toBe(200)
    expect((await res.json()).sinVerificar).toBeUndefined()
    expect(generateQuiz).toHaveBeenCalledTimes(1)
  })

  it('mal y después ok: dos generaciones y devuelve la segunda', async () => {
    verificarPregunta.mockResolvedValueOnce({ estado: 'mal' }).mockResolvedValueOnce({ estado: 'ok' })
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(generateQuiz).toHaveBeenCalledTimes(2)
  })

  it('mal dos veces: 409 con el texto y sin pregunta', async () => {
    verificarPregunta.mockResolvedValue({ estado: 'mal' })
    const res = await pedir()
    expect(res.status).toBe(409)
    const cuerpo = await res.json()
    expect(cuerpo.question).toBeNull()
    expect(cuerpo.error).toBe('No pudimos armar otra pregunta con la clave verificada. Probá de nuevo.')
    expect(generateQuiz).toHaveBeenCalledTimes(2)
  })

  it('timeout del verificador: la pregunta vuelve con sinVerificar', async () => {
    verificarPregunta.mockResolvedValue({ estado: 'sin_verificar' })
    const res = await pedir()
    expect(res.status).toBe(200)
    const cuerpo = await res.json()
    expect(cuerpo.sinVerificar).toBe(true)
    expect(cuerpo.question).toBeTruthy()
  })

  it('si el verificador lanza, la pregunta sale sin verificar', async () => {
    verificarPregunta.mockRejectedValue(new Error('boom'))
    const res = await pedir()
    expect(res.status).toBe(200)
    expect((await res.json()).sinVerificar).toBe(true)
  })

  it('MAESTRIA_MODELO_VERIFICAR_PREGUNTA=ninguno: no verifica', async () => {
    apagado.valor = true
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(verificarPregunta).not.toHaveBeenCalled()
    expect((await res.json()).sinVerificar).toBeUndefined()
  })
})
