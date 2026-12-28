import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * EQC11.1 · Dos envíos del mismo intento a la vez: el segundo busca el `clientAttemptId` antes de que el primero termine y
 * cuenta los intentos después. No es un rechazo: el intento ya está guardado y se responde con él.
 */
const m = vi.hoisted(() => ({ previos: [] as unknown[][], usados: 1 }))

vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    vi.fn(async (partes: TemplateStringsArray) => {
      const t = partes.join('?').replace(/\s+/g, ' ')
      if (t.startsWith('SELECT id FROM users WHERE id') || t.startsWith(' SELECT id FROM users WHERE id')) return [{ id: 'u' }]
      if (t.includes('WHERE client_attempt_id')) return m.previos.shift() ?? []
      if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
        return [{ id: 12, classroom_id: 4, opens_at: null, due_at: null, max_attempts: 1, classroom_status: 'open', solo_user_id: null, solo_invitacion_id: null }]
      }
      if (t.includes('COUNT(*)::int AS used')) return [{ used: m.usados }]
      return []
    }),
    { transaction: vi.fn() },
  ),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'alumno-1', role: 'ALUMNO', isGuest: false, displayName: 'Clara', email: null }),
}))

import { ASSIGNMENT_STATE_LABEL } from '@/lib/classrooms'
import { POST } from './route'

const entregar = () =>
  POST(
    new Request('http://x/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientAttemptId: 'intento-0001',
        subject: 'Física',
        mode: 'practico',
        topics: [{ id: 't1', name: 'Fuerza' }],
        totalQuestions: 1,
        correctAnswers: 1,
        ungradedAnswers: 0,
        score: 10,
        assignmentId: 12,
        answers: [{ questionId: 'q1', seleccionServidor: { type: 'true_false', value: true } }],
      }),
    }),
  )
const guardado = { id: 777, classroom_id: 4, assignment_id: 12, attempt_number: 1 }

beforeEach(() => {
  m.previos = []
  m.usados = 1
})

describe('save-result · EQC11.1 · el mismo intento dos veces a la vez', () => {
  it('si mientras tanto quedó guardado, contesta con ese intento y no «sin intentos»', async () => {
    m.previos = [[], [guardado]]
    const res = await entregar()
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ quizAttemptId: 777, duplicado: true })
  })

  it('si no está guardado, el rechazo de siempre', async () => {
    const res = await entregar()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(ASSIGNMENT_STATE_LABEL.sin_intentos)
  })
})
