import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS1: el lote no se cae por las barras de LaTeX (modelo simulado, sin red). */
const { generateObject, generateText, modeloPara } = vi.hoisted(() => ({
  generateObject: vi.fn(),
  generateText: vi.fn(),
  modeloPara: vi.fn(),
}))

vi.mock('ai', () => ({ generateObject, generateText }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/modelos-ia', () => ({ modeloPara }))

import { generateQuiz, type QuizRequestParams } from './quiz-generation'

const BS = String.fromCharCode(92)
const b = (s: string) => s.split('@').join(BS)
const TEMAS = [{ id: 't1', name: 'Fracciones' }]

const params: QuizRequestParams = {
  subject: 'Matemática',
  subjectUnits: [{ name: 'Unidad 1', caracter: 'procedimental', topics: TEMAS } as never],
  topics: TEMAS,
  mode: 'practico',
  previousQuestions: [],
  questionCount: 1,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: ['multiple_choice'],
}

beforeEach(() => {
  generateObject.mockReset()
  generateText.mockReset()
  modeloPara.mockReset()
  modeloPara.mockReturnValue({ modelo: 'modelo-simulado' })
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {})
})

describe('generateQuiz con LaTeX de una sola barra', () => {
  it('generateObject no parsea, el camino de texto repara y el LaTeX llega intacto', async () => {
    generateObject.mockRejectedValue(new Error('Bad escaped character in JSON'))
    const json = b(
      '{"questions":[{"id":"q1","type":"multiple_choice","topic":"t1","topicName":"Fracciones","question":"Calculá $-@frac{7}{4} @times 2$ con $@sqrt{9}$ y $x @geq 2$",' +
        '"options":["$@left( -@frac{1}{2} @right)^2$","$3 @times 10^{-2}$","$@dfrac{1}{4}$","$@neq 0$"],"correctAnswer":0,"explanation":"Porque $@beta @cdot @rho$."}]}',
    )
    generateText.mockResolvedValue({ text: '```json\n' + json + '\n```', usage: undefined })

    const res = await generateQuiz(params)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.questions).toHaveLength(1)
    const q = res.questions[0] as { question: string; options: string[]; explanation: string }
    expect(q.question).toBe(b('Calculá $-@frac{7}{4} @times 2$ con $@sqrt{9}$ y $x @geq 2$'))
    expect(q.options).toContain(b('$@left( -@frac{1}{2} @right)^2$'))
    expect(q.options).toContain(b('$@neq 0$'))
    expect(q.explanation).toBe(b('Porque $@beta @cdot @rho$.'))
  })

  it('si generateObject entrega el texto ya corrompido (form feed, tab), se restaura', async () => {
    const corrupto = JSON.parse('{"q":"Calculá $' + BS + 'frac{1}{2} ' + BS + 'times 3$"}').q
    generateObject.mockResolvedValue({
      object: {
        questions: [
          { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: corrupto, options: ['uno', 'dos', 'tres', 'cuatro'], correctAnswer: 0, explanation: 'ok' },
        ],
      },
      usage: undefined,
    })
    const res = await generateQuiz(params)
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect((res.questions[0] as { question: string }).question).toBe(b('Calculá $@frac{1}{2} @times 3$'))
  })
})
