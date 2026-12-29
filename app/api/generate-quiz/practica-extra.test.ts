import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * P4 · /api/generate-quiz con `practicaExtraId`: los parámetros salen de la
 * tarea (no del cuerpo), la IA se le cobra al docente, y las preguntas nuevas
 * no repiten las de la tarea ni las de prácticas anteriores (dedup).
 */
const { generateObject, generateText, guardAiCall, guardFinish, guardFail, sqlMock, getViewer, paramsDePracticaExtra, liberarPracticaExtra } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  guardAiCall: vi.fn(),
  guardFinish: vi.fn(),
  guardFail: vi.fn(),
  sqlMock: vi.fn(),
  getViewer: vi.fn(),
  paramsDePracticaExtra: vi.fn(),
  liberarPracticaExtra: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => (model: string) => ({ modelId: model }) }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn() }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: vi.fn() }))
// C612: la marca tiene sus tests en practica-extra.c612.test.ts.
vi.mock('@/lib/practica-extra-server', () => ({ paramsDePracticaExtra, liberarPracticaExtra, marcarPracticaExtraGenerada: async () => true }))

import { POST } from './route'

const pregunta = (texto: string, n: number) => ({
  id: `g${n}`,
  topic: 'limites',
  topicName: 'Límites',
  question: texto,
  explanation: 'Porque sí.',
  type: 'multiple_choice' as const,
  options: ['a', 'b', 'c', 'd'],
  correctAnswer: 0,
})

const DE_LA_TAREA = 'Calculá el límite de x² cuando x tiende a 2.'
const DE_UNA_PRACTICA_ANTERIOR = '¿La función 1/x es continua en x = 0?'

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  getViewer.mockResolvedValue({ id: 'guest_ana', role: 'ALUMNO', isGuest: true, displayName: 'Ana', email: null })
  sqlMock.mockResolvedValue([])
  liberarPracticaExtra.mockResolvedValue(undefined)
  guardAiCall.mockResolvedValue({ ok: true, viewer: {}, actor: 'docente', finish: guardFinish, fail: guardFail })
  paramsDePracticaExtra.mockResolvedValue({
    params: {
      subject: 'Análisis Matemático I',
      subjectUnits: [],
      topics: [{ id: 'limites', name: 'Límites' }],
      mode: 'practico',
      previousQuestions: [{ question: DE_LA_TAREA }, { question: DE_UNA_PRACTICA_ANTERIOR }],
      questionCount: 2,
      nivel: 'Superior',
      carrera: 'Análisis de Sistemas',
      difficulty: 'intermedio',
      explicitQuestionTypes: ['multiple_choice'],
      teacherProgramId: 7,
    },
    docente: { id: 'docente-mauro', email: 'm@ejemplo.com' },
    classroomId: 4,
  })
})

describe('P4 · generar una práctica extra', () => {
  it('no repite preguntas de la tarea ni de prácticas anteriores (ni reescritas con otra puntuación)', async () => {
    generateObject
      .mockResolvedValueOnce({
        object: {
          questions: [
            pregunta(DE_LA_TAREA, 1),
            pregunta('¿la función 1/x es continua en x=0', 2), // la misma, sin signos ni espacios
            pregunta('Calculá el límite de 3x + 1 cuando x tiende a 0.', 3),
          ],
        },
        usage: {},
      })
      .mockResolvedValue({ object: { questions: [pregunta('¿Existe el límite de |x|/x en 0?', 4)] }, usage: {} })

    const res = await POST(new Request('http://x/api/generate-quiz', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
    expect(res.status).toBe(200)
    const { questions } = (await res.json()) as { questions: { question: string }[] }
    const textos = questions.map((q) => q.question)
    expect(textos).toEqual(['Calculá el límite de 3x + 1 cuando x tiende a 0.', '¿Existe el límite de |x|/x en 0?'])
  })

  it('los parámetros salen de la tarea (no del cuerpo) y la IA se le cobra al docente', async () => {
    generateObject.mockResolvedValue({ object: { questions: [pregunta('Uno nuevo', 1), pregunta('Otro nuevo', 2)] }, usage: {} })
    await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31, subject: 'Otra cosa', questionCount: 40 }) }))
    expect(paramsDePracticaExtra).toHaveBeenCalledWith('guest_ana', 31)
    expect(guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ cobrarA: { id: 'docente-mauro', email: 'm@ejemplo.com' } }))
  })

  it('una práctica que no es suya (o ya usada) es 404 y no gasta', async () => {
    paramsDePracticaExtra.mockResolvedValue(null)
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
    expect(res.status).toBe(404)
    expect(guardAiCall).not.toHaveBeenCalled()
    expect(generateObject).not.toHaveBeenCalled()
  })
})

describe('BE1 · la práctica extra y el verificador', () => {
  const ANTES = process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
  afterEach(() => {
    if (ANTES === undefined) delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
    else process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = ANTES
  })
  const llamadasDelVerificador = () => sqlMock.mock.calls.filter((c) => String((c[0] as string[]).join('?')).includes("'verificar_pregunta'"))

  it('con el verificador prendido, cada llamada se anota al alumno (no al docente)', async () => {
    delete process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA
    generateObject.mockResolvedValue({ object: { questions: [pregunta('Uno nuevo', 1), pregunta('Otro nuevo', 2)] }, usage: {} })
    await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
    const filas = llamadasDelVerificador()
    expect(filas.length).toBeGreaterThan(0)
    expect(filas[0].slice(1, 3)).toEqual(['guest_ana', true])
  })

  it('la válvula (ninguno): camino de siempre, sin verificador', async () => {
    process.env.MAESTRIA_MODELO_VERIFICAR_PREGUNTA = 'ninguno'
    generateObject.mockResolvedValue({ object: { questions: [pregunta('Uno nuevo', 1), pregunta('Otro nuevo', 2)] }, usage: {} })
    const res = await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
    expect(res.status).toBe(200)
    expect(generateObject).toHaveBeenCalledTimes(1)
    expect(llamadasDelVerificador()).toHaveLength(0)
  })
})

describe('P4 · Ronda T · A4: la práctica extra usa el área del programa de la tarea', () => {
  it('con un programa de Antropología: sin LaTeX y con "práctico" como análisis de casos', async () => {
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
      partes.join('?').includes('FROM teacher_programs')
        ? [{ subject_name: 'Temas de Antropología Cultural en Psicología', pedagogy_profile: { area: 'sociales', areaConfianza: 0.9, areaOrigen: 'ia' }, units: [] }]
        : [],
    )
    generateObject.mockResolvedValue({ object: { questions: [pregunta('Uno nuevo', 1), pregunta('Otro nuevo', 2)] }, usage: {} })
    await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
    const { system, prompt } = generateObject.mock.calls[0][0]
    expect(system).toContain('ÁREA Y CÓMO SE EVALÚA: Ciencias sociales y humanidades')
    expect(system).not.toContain('FORMATO ESTRICTO PARA CONTENIDO MATEMÁTICO')
    expect(prompt).toContain('MODO PRÁCTICO: Análisis de situaciones')
  })
})

describe('Ronda T · A4: tipos por defecto del código (el diagnóstico)', () => {
  it('no habilitan la numérica en lo conceptual; los tildados a mano, sí', async () => {
    const { generateQuiz } = await import('@/lib/quiz-generation')
    generateObject.mockResolvedValue({ object: { questions: [pregunta('Uno nuevo', 1), pregunta('Otro nuevo', 2)] }, usage: {} })
    const base = {
      subject: 'Temas de Antropología Cultural en Psicología',
      subjectUnits: [],
      topics: [{ id: 't', name: 'Etnocentrismo' }],
      mode: 'practico',
      previousQuestions: [],
      questionCount: 2,
      nivel: 'Superior',
      carrera: '',
      difficulty: 'intermedio',
      explicitQuestionTypes: ['multiple_choice', 'numeric'] as ('multiple_choice' | 'numeric')[],
    }
    await generateQuiz({ ...base, tiposPorDefecto: true })
    expect(generateObject.mock.calls[0][0].system).not.toContain('TIPO "numeric"')
    generateObject.mockClear()
    await generateQuiz(base)
    expect(generateObject.mock.calls[0][0].system).toContain('TIPO "numeric"')
  })
})

describe('L10-1 · la práctica que no se pudo armar libera su reserva', () => {
  const pedir = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }) }))
  const rechazo = () => ({ ok: false, response: Response.json({ questions: [], error: 'Sin cupo' }, { status: 429 }) })
  const soloRepetidas = () => generateObject.mockResolvedValue({ object: { questions: [pregunta(DE_LA_TAREA, 1)] }, usage: {} })

  it('el guard no deja pasar', async () => {
    guardAiCall.mockResolvedValue(rechazo())
    const res = await pedir()
    expect(res.status).toBe(429)
    expect(liberarPracticaExtra).toHaveBeenCalledWith('guest_ana', 31)
  })

  it('el guard salta con una excepción: libera y la excepción sigue su camino', async () => {
    guardAiCall.mockRejectedValue(new Error('sin base'))
    await expect(pedir()).rejects.toThrow('sin base')
    expect(liberarPracticaExtra).toHaveBeenCalledWith('guest_ana', 31)
  })

  it('la generación no da preguntas (!ok) después de gastar IA: la reserva cuenta (C324)', async () => {
    soloRepetidas()
    const res = await pedir()
    expect(res.status).toBe(409)
    expect(liberarPracticaExtra).not.toHaveBeenCalled()
  })

  it('la generación no da preguntas (!ok) sin haber gastado IA: libera', async () => {
    generateObject.mockResolvedValue({ object: { questions: [pregunta(DE_LA_TAREA, 1)] }, usage: undefined })
    const res = await pedir()
    expect(res.status).toBe(409)
    expect(liberarPracticaExtra).toHaveBeenCalledWith('guest_ana', 31)
  })

  it('la generación salta con una excepción', async () => {
    generateObject.mockRejectedValue(new Error('boom'))
    const res = await pedir()
    expect(res.status).toBe(502)
    expect(liberarPracticaExtra).toHaveBeenCalledWith('guest_ana', 31)
  })

  it('si el alumno cortó el pedido, no libera (la IA ya se gastó)', async () => {
    const corte = new AbortController()
    generateObject.mockImplementation(async () => {
      corte.abort()
      throw new Error('aborted')
    })
    await POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ practicaExtraId: 31 }), signal: corte.signal }))
    expect(liberarPracticaExtra).not.toHaveBeenCalled()
  })

  it('cuando sale bien, no libera', async () => {
    generateObject.mockResolvedValue({ object: { questions: [pregunta('Uno nuevo', 1), pregunta('Otro nuevo', 2)] }, usage: {} })
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(liberarPracticaExtra).not.toHaveBeenCalled()
  })

  it('si liberar falla, la respuesta original no cambia (las tres ramas)', async () => {
    liberarPracticaExtra.mockRejectedValue(new Error('no se pudo borrar'))
    guardAiCall.mockResolvedValueOnce(rechazo())
    expect((await pedir()).status).toBe(429)
    generateObject.mockResolvedValue({ object: { questions: [pregunta(DE_LA_TAREA, 1)] }, usage: undefined })
    expect((await pedir()).status).toBe(409)
    generateObject.mockRejectedValue(new Error('boom'))
    expect((await pedir()).status).toBe(502)
    expect(liberarPracticaExtra).toHaveBeenCalledTimes(3)
  })
})
