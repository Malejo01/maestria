import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS255 · Texto vacío con `finishReason: 'length'` es un error propio y no se reintenta; con otro motivo, como siempre (IA simulada). */
const { generateObject, generateText, modeloPara } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  modeloPara: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara, verificadorApagado: () => true, opcionesDeEsfuerzo: () => ({}) }))

import { ErrorTopeDeSalida, esErrorDeParseo, generateQuiz, type QuizRequestParams } from './quiz-generation'

const TEMAS = [{ id: 't1', name: 'Fracciones' }]
const params: QuizRequestParams = {
  subject: 'Matemática',
  subjectUnits: [{ name: 'Unidad 1', caracter: 'conceptual', topics: TEMAS } as never],
  topics: TEMAS,
  mode: 'practico',
  previousQuestions: [],
  questionCount: 2,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: ['multiple_choice'],
}

let avisos: string[]
beforeEach(() => {
  generateObject.mockReset()
  generateText.mockReset()
  modeloPara.mockReset()
  modeloPara.mockReturnValue({ modelo: 'modelo-simulado' })
  generateObject.mockRejectedValue(new Error('No object generated: response did not match schema.'))
  avisos = []
  vi.spyOn(console, 'warn').mockImplementation((...a) => void avisos.push(a.join(' ')))
  for (const m of ['log', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('generateQuiz · LS255 · salida vacía por tope', () => {
  it('texto vacío con finishReason length: ErrorTopeDeSalida, una sola llamada de texto y el log con los números', async () => {
    generateText.mockResolvedValue({ text: '', finishReason: 'length', usage: { outputTokens: 8000, outputTokenDetails: { reasoningTokens: 7990 } } })
    const error = await generateQuiz(params).catch((e) => e)
    expect(error).toBeInstanceOf(ErrorTopeDeSalida)
    expect((error as ErrorTopeDeSalida).tokensDeSalida).toBe(8000)
    expect((error as ErrorTopeDeSalida).tokensDeRazonamiento).toBe(7990)
    expect(generateText).toHaveBeenCalledTimes(1)
    expect(avisos.some((a) => a.includes('finishReason=length') && a.includes('tokensDeSalida=8000') && a.includes('tokensDeRazonamiento=7990'))).toBe(true)
    // La ruta del diagnóstico no lo reintenta: es el mismo pedido con el mismo tope.
    expect(esErrorDeParseo(error)).toBe(false)
  })

  it('texto vacío con otro finishReason sigue como hoy: error de parseo, que sí se reintenta', async () => {
    generateText.mockResolvedValue({ text: '', finishReason: 'stop', usage: { outputTokens: 3 } })
    const error = await generateQuiz(params).catch((e) => e)
    expect(error).not.toBeInstanceOf(ErrorTopeDeSalida)
    expect((error as Error).message).toBe('No object generated: could not parse the response.')
    expect(esErrorDeParseo(error)).toBe(true)
  })

  it('si el generateObject principal trae finishReason y tokens en el error, se loguean (sin contenido)', async () => {
    generateObject.mockRejectedValue(Object.assign(new Error('No object generated: response did not match schema.'), { finishReason: 'length', usage: { outputTokens: 8000 } }))
    generateText.mockResolvedValue({ text: '', finishReason: 'length', usage: { outputTokens: 8000 } })
    await generateQuiz(params).catch(() => undefined)
    expect(avisos.some((a) => a.includes('[generateObject] finishReason=length tokensDeSalida=8000'))).toBe(true)
  })
})
