import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L59 (K3) · Con `soloTipos` el modelo no recibe el pedido de una respuesta corta, ni se cuela una. */
const { generateObject } = vi.hoisted(() => ({ generateObject: vi.fn() }))
vi.mock('ai', () => ({ generateObject, generateText: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))

import { generateQuiz, type QuizRequestParams } from './quiz-generation'
import type { QuestionType } from './types'

const tema = { id: 't1', name: 'Elasticidad precio de la demanda' }
const SIN_CORTA: QuestionType[] = ['multiple_choice', 'true_false', 'numeric']
const params = (tipos: QuestionType[], mode = 'practico'): QuizRequestParams => ({
  subject: 'Economía',
  subjectUnits: [{ name: 'Unidad 1', caracter: 'cuantitativo', topics: [tema] } as never],
  topics: [tema],
  mode,
  previousQuestions: [],
  questionCount: 4,
  nivel: 'Secundario',
  carrera: '',
  difficulty: 'intermedio',
  explicitQuestionTypes: tipos,
  soloTipos: SIN_CORTA,
})
const listas = () => generateObject.mock.calls.map(([a]) => String((a as { schemaDescription: string }).schemaDescription.match(/\(([^)]*)\)\.$/)?.[1]))

beforeEach(() => {
  generateObject.mockReset().mockResolvedValue({ object: { questions: [{ id: 'x', type: 'short_answer', topic: 't1', topicName: tema.name, question: 'Nombrá el concepto.', correctAnswer: 'x', acceptedAnswers: ['x'], explanation: 'Porque sí.' }] }, usage: undefined })
})

describe('K3 · soloTipos', () => {
  it.each([
    ['pedidos a mano', ['short_answer', 'multiple_choice'] as QuestionType[]],
    ['sin pedir ninguno', [] as QuestionType[]],
    ['solo la corta', ['short_answer'] as QuestionType[]],
  ])('%s', async (_caso, tipos) => {
    for (const mode of ['practico', 'mixto']) {
      generateObject.mockClear()
      const r = await generateQuiz(params(tipos, mode))
      expect(listas().length).toBeGreaterThan(0)
      for (const lista of listas()) for (const t of lista.split(', ')) expect(SIN_CORTA).toContain(t)
      if (r.ok) expect(r.questions.some((q) => q.type === 'short_answer')).toBe(false)
    }
  })
})
