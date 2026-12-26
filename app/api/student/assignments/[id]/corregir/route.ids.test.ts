/** EQB16.1 · Dos preguntas guardadas como «q1»: cada una se corrige contra la suya. Sin IA ni base. */
import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'u1', isGuest: false }) }))
vi.mock('@/lib/destinatarios-server', () => ({ conDestinatarios: async (filas: unknown[]) => filas }))
vi.mock('@/lib/respuestas-reveladas-server', () => ({
  tieneLa057: async () => false,
  leerRevelada: vi.fn(),
  fijarRevelada: vi.fn(),
  guardarFeedback: vi.fn(),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const pregunta = (question: string, correctAnswer: boolean) => ({ id: 'q1', type: 'true_false', topic: 't', topicName: 'T', question, explanation: 'x', correctAnswer })

async function corregir(questionId: string, value: boolean) {
  const res = await POST(
    new Request('http://localhost/api/student/assignments/5/corregir', { method: 'POST', body: JSON.stringify({ questionId, seleccion: { type: 'true_false', value } }) }),
    { params: Promise.resolve({ id: '5' }) },
  )
  return (await res.json()) as { isCorrect: boolean; pregunta: { id: string; question: string } }
}

beforeEach(() => {
  m.sql.mockResolvedValue([
    { id: 5, classroom_id: 1, opens_at: null, due_at: null, max_attempts: null, classroom_status: 'open', questions: [pregunta('primera', true), pregunta('segunda', false)], intentos_usados: 0 },
  ])
})

describe('POST /corregir · ids repetidos (EQB16.1)', () => {
  it('la primera sigue siendo q1', async () => {
    expect(await corregir('q1', true)).toMatchObject({ isCorrect: true, pregunta: { id: 'q1', question: 'primera' } })
  })

  it('la segunda es q1-2 y se corrige contra la suya', async () => {
    expect(await corregir('q1-2', false)).toMatchObject({ isCorrect: true, pregunta: { id: 'q1-2', question: 'segunda' } })
  })
})
