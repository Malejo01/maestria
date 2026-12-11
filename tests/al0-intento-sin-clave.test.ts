import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AL0 · /api/quiz/attempt/[id]: de una tarea con intentos por delante no sale
 * la clave; sin intentos, vencida o práctica libre, como antes; un
 * diagnóstico sigue sin respuestas (AK).
 */
const m = vi.hoisted(() => ({
  intento: {} as Record<string, unknown>,
  tarea: null as Record<string, unknown> | null,
}))

const RESPUESTA = {
  id: 1, question_index: 0, question_id: 'q1', question_text: '¿?', question_type: 'multiple_choice',
  options: ['a', 'b'], selected_answer: 0, correct_answer: 1, answer_payload: { selectedAnswer: 0, correctAnswer: 1, acceptedAnswers: ['x'] },
  is_correct: false, explanation: 'LA CLAVE', error_explanation: 'LA CLAVE 2', topic_name: 'T',
}

vi.mock('@/lib/db', () => ({
  sql: async (p: TemplateStringsArray) => {
    const t = p.join('?')
    if (t.includes('FROM quiz_attempts att')) return [m.intento]
    if (t.includes('FROM quiz_answers')) return [RESPUESTA]
    if (t.includes('FROM classroom_assignments a')) return m.tarea ? [m.tarea] : []
    return []
  },
}))
vi.mock('@/auth', () => ({ auth: vi.fn(async () => ({ user: { id: 'beto' } })) }))

import { GET } from '@/app/api/quiz/attempt/[id]/route'

const ver = async () => (await GET(new Request('http://x'), { params: Promise.resolve({ id: '9' }) })).json()
const abierta = { opens_at: null, due_at: null, max_attempts: 2, classroom_status: 'open', usados: 1 }

beforeEach(() => {
  m.intento = { id: 9, assignment_id: 12, es_diagnostico: false, score: 5, correct_answers: 1, incorrect_answers: 1 }
  m.tarea = { ...abierta }
})

describe('/api/quiz/attempt/[id] (AL0)', () => {
  it('con intentos por delante: lo que eligió y si acertó, sin la clave ni la explicación', async () => {
    const { answers } = await ver()
    expect(answers[0]).toMatchObject({ selected_answer: 0, is_correct: false, correct_answer: null, explanation: '', error_explanation: null })
    expect(answers[0].answer_payload).toEqual({ selectedAnswer: 0 })
    expect(JSON.stringify(answers)).not.toContain('LA CLAVE')
  })

  it('BO3 · una corta revisada por la docente deja pasar la marca, pero no lo que dijo la IA (su motivo puede nombrar la clave)', async () => {
    const original = { ...RESPUESTA }
    RESPUESTA.answer_payload = {
      selectedText: 'x', acceptedAnswers: ['LA RESPUESTA'],
      correccionIa: { isCorrect: false, feedback: 'La respuesta era LA RESPUESTA' },
      corregidaPorDocente: { valoracion: 'parcial', nota: 'Casi.', el: '2026-12-10T22:00:00.000Z' },
    } as never
    try {
      const { answers } = await ver()
      expect(answers[0].answer_payload).toEqual({ selectedText: 'x', corregidaPorDocente: { valoracion: 'parcial', nota: 'Casi.', el: '2026-12-10T22:00:00.000Z' } })
      expect(JSON.stringify(answers)).not.toContain('LA RESPUESTA')
    } finally {
      Object.assign(RESPUESTA, original)
    }
  })

  it('sin intentos que queden: completo, como antes', async () => {
    m.tarea = { ...abierta, usados: 2 }
    expect((await ver()).answers[0]).toMatchObject({ correct_answer: 1, explanation: 'LA CLAVE' })
  })

  it('tarea vencida: completo', async () => {
    m.tarea = { ...abierta, due_at: '2020-01-01T00:00:00.000Z' }
    expect((await ver()).answers[0].correct_answer).toBe(1)
  })

  it('práctica libre (sin tarea): completo', async () => {
    m.intento = { ...m.intento, assignment_id: null }
    expect((await ver()).answers[0].correct_answer).toBe(1)
  })

  it('un diagnóstico sigue sin respuestas ni resultado (AK)', async () => {
    m.intento = { ...m.intento, es_diagnostico: true }
    const r = await ver()
    expect(r.answers).toEqual([])
    expect(r.attempt.score).toBeUndefined()
  })
})
