import { beforeEach, describe, expect, it, vi } from 'vitest'

/** AU6b — opciones equivalentes y plantillas repetidas se descartan y se reponen (IA simulada). */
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

import { generateQuiz, type MotivoDeDescarte, type QuizRequestParams } from './quiz-generation'

const TEMAS = [{ id: 't1', name: 'Fracciones' }]

function mc(question: string, options: string[]): Record<string, unknown> {
  return { id: `q${Math.random()}`, topic: 't1', topicName: 'Fracciones', type: 'multiple_choice', question, options, correctAnswer: 0, explanation: 'Porque sí.' }
}

const params = (questionCount: number): QuizRequestParams => ({
  subject: 'Matemática',
  subjectUnits: [{ name: 'Unidad 1', caracter: 'conceptual', topics: TEMAS } as never],
  topics: TEMAS,
  mode: 'practico',
  previousQuestions: [],
  questionCount,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: ['multiple_choice'],
})

beforeEach(() => {
  generateObject.mockReset()
  generateText.mockReset()
  modeloPara.mockReset()
  modeloPara.mockReturnValue({ modelo: 'modelo-simulado' })
  generateText.mockRejectedValue(new Error('sin respaldo'))
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('generateQuiz · AU6b', () => {
  it('descarta la pregunta con dos opciones equivalentes (7/12 y 7/12; 6/8 y 9/12) con motivo opciones_equivalentes', async () => {
    const buenas = [
      mc('Qué fracción representa la porción de pizza que sobró en la fuente grande', ['1/2', '1/3', '2/5', '3/7']),
      mc('Cuánto es la suma de las dos partes del tanque de agua que se llenaron hoy', ['5/6', '2/6', '1/6', '3/8']),
    ]
    generateObject.mockResolvedValueOnce({
      object: {
        questions: [
          mc('Cuánto es la suma de un tercio de litro y un cuarto de litro de jugo', ['5/12', '7/12', '7/12', '2/7']),
          mc('Qué fracción representa tres cuartos de una torta repartida en partes iguales', ['6/8', '2/3', '9/12', '1/2']),
          buenas[0],
        ],
      },
      usage: undefined,
    })
    generateObject.mockResolvedValue({ object: { questions: [buenas[1], mc('Cuántos cuartos de hora hay en una hora y media de película', ['6', '5', '4', '3'])] }, usage: undefined })
    const descartes: MotivoDeDescarte[] = []
    const res = await generateQuiz(params(3), undefined, { descarte: (_, m) => void descartes.push(m) })
    expect(descartes.filter((m) => m === 'opciones_equivalentes')).toHaveLength(2)
    expect(res.ok).toBe(true)
    if (res.ok) {
      for (const q of res.questions) expect(q.question).not.toMatch(/un tercio de litro|tres cuartos de una torta/)
    }
  })

  it('descarta la misma plantilla con otros números dentro de la misma generación', async () => {
    generateObject.mockResolvedValueOnce({
      object: {
        questions: [
          mc('Marcela piensa un número, lo multiplica por 3 y al resultado le suma 5. Después de hacer la cuenta obtiene 20. ¿Qué número pensó Marcela al empezar?', ['5', '6', '7', '8']),
          mc('Marcela piensa un número, lo multiplica por 4 y al resultado le suma 7. Después de hacer la cuenta obtiene 31. ¿Qué número pensó Marcela al empezar?', ['5', '6', '7', '8']),
        ],
      },
      usage: undefined,
    })
    generateObject.mockResolvedValue({ object: { questions: [mc('Cuál de estas fracciones es la mayor entre las cuatro que se muestran abajo', ['3/4', '1/2', '1/3', '1/4'])] }, usage: undefined })
    const descartes: MotivoDeDescarte[] = []
    await generateQuiz(params(2), undefined, { descarte: (_, m) => void descartes.push(m) })
    expect(descartes).toContain('plantilla_repetida')
  })
})

describe('esErrorDeParseo · AU6b', () => {
  it('sólo los errores de lectura se reintentan', async () => {
    const { esErrorDeParseo } = await import('./quiz-generation')
    expect(esErrorDeParseo(new Error('No object generated: could not parse the response.'))).toBe(true)
    expect(esErrorDeParseo(new SyntaxError('Unexpected token in JSON at position 4'))).toBe(true)
    expect(esErrorDeParseo(new Error('429 Too Many Requests'))).toBe(false)
    expect(esErrorDeParseo(new Error('402 Payment Required'))).toBe(false)
    expect(esErrorDeParseo(new Error('The operation was aborted'))).toBe(false)
    expect(esErrorDeParseo(new Error('fetch failed'))).toBe(false)
  })
})
