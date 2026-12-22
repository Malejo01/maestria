import { describe, expect, it, vi } from 'vitest'

vi.mock('ai', () => ({ generateObject: vi.fn(), generateText: vi.fn() }))
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'modelo-simulado' }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))

import { shuffleAndRenumber, type GeneratedQuestion } from './quiz-generation'

/** COM2b · Caracterización de `shuffleAndRenumber` antes de exportarla: la conducta no cambia. */
const mc = {
  id: 'x', type: 'multiple_choice', topic: 't1', topicName: 'Tema', question: '¿Cuál es?', explanation: 'Porque.',
  options: ['A', 'B', 'C', 'D'], correctAnswer: 2,
} as unknown as GeneratedQuestion

describe('shuffleAndRenumber (caracterización)', () => {
  it('renumera y conserva cuál es la opción correcta, con cualquier azar', () => {
    for (const azar of [() => 0, () => 0.5, () => 0.99, Math.random]) {
      const r = shuffleAndRenumber(mc, 'q7', azar) as unknown as { id: string; options: string[]; correctAnswer: number }
      expect(r.id).toBe('q7')
      expect([...r.options].sort()).toEqual(['A', 'B', 'C', 'D'])
      expect(r.options[r.correctAnswer]).toBe('C')
    }
  })

  it('con el mismo azar da el mismo orden', () => {
    const a = shuffleAndRenumber(mc, 'q1', () => 0.3) as unknown as { options: string[] }
    const b = shuffleAndRenumber(mc, 'q1', () => 0.3) as unknown as { options: string[] }
    expect(a.options).toEqual(b.options)
  })

  it('un tipo sin opciones solo cambia el id', () => {
    const tf = { id: 'x', type: 'true_false', topic: 't', topicName: 'T', question: 'Q', explanation: 'E', correctAnswer: true } as unknown as GeneratedQuestion
    expect(shuffleAndRenumber(tf, 'q3', () => 0)).toEqual({ ...tf, id: 'q3' })
  })

  it('multiple_response remapea las correctas', () => {
    const mr = { id: 'x', type: 'multiple_response', topic: 't', topicName: 'T', question: 'Q', explanation: 'E', options: ['A', 'B', 'C'], correctAnswers: [0, 2] } as unknown as GeneratedQuestion
    const r = shuffleAndRenumber(mr, 'q2', () => 0.1) as unknown as { options: string[]; correctAnswers: number[] }
    expect(r.correctAnswers.map((i) => r.options[i]).sort()).toEqual(['A', 'C'])
  })
})
