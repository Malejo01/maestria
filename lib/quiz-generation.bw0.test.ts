import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BW0 — la consigna que depende de algo que no se ve (subrayado, imagen, texto ausente) se descarta y se repone (IA simulada). */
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

const TEMAS = [{ id: 't1', name: 'Polisemia' }]

function mc(question: string, options: string[]): Record<string, unknown> {
  return { id: `q${Math.random()}`, topic: 't1', topicName: 'Polisemia', type: 'multiple_choice', question, options, correctAnswer: 0, explanation: 'Porque sí.' }
}

const params = (questionCount: number): QuizRequestParams => ({
  subject: 'Lengua',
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

describe('generateQuiz · BW0', () => {
  it('descarta «la palabra subrayada» con motivo consigna-sin-formato y repone con otra pregunta', async () => {
    const buena = mc('Cuántos significados tiene la palabra "banco" en las frases del enunciado de clase', ['Varios', 'Uno', 'Ninguno', 'Dos exactos'])
    generateObject.mockResolvedValueOnce({
      object: {
        questions: [
          mc('Indicá en cada caso si la palabra **subrayada** presenta polisemia u homonimia en la frase', ['Polisemia', 'Homonimia', 'Ninguna', 'Ambas']),
          buena,
        ],
      },
      usage: undefined,
    })
    generateObject.mockResolvedValue({
      object: { questions: [mc('Qué relación hay entre los dos sentidos de la palabra "pie" en pie de la montaña', ['Polisemia', 'Homonimia', 'Antonimia', 'Sinonimia'])] },
      usage: undefined,
    })
    const descartes: MotivoDeDescarte[] = []
    const res = await generateQuiz(params(2), undefined, { descarte: (_, m) => void descartes.push(m) })
    expect(descartes).toContain('consigna-sin-formato')
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.questions).toHaveLength(2)
      for (const q of res.questions) expect(q.question).not.toMatch(/subrayad/)
    }
  })
})
