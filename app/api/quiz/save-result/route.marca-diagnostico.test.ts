import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQD1.4 · El intento de un diagnóstico queda marcado al guardarse. Sin la 084 no se escribe nada de más y el guardado sigue. */
const m = vi.hoisted(() => ({
  tipo: 'diagnostico' as string | null,
  columna: true,
  fallaLaColumna: false,
  guardadas: [] as string[],
  venceEl: null as Date | null,
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray) => {
      const texto = strings.join('?').replace(/\s+/g, ' ').trim()
      return {
        texto,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          return Promise.resolve()
            .then(() => responder(texto))
            .then(ok, mal)
        },
      }
    },
    {
      transaction: vi.fn(async (consultas: { texto: string }[]) => {
        m.guardadas.push(...consultas.map((c) => c.texto))
        return []
      }),
    },
  )
  return { sql }
})
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'alumno-1', role: 'ALUMNO', isGuest: false, displayName: 'Clara', email: null }),
}))

import { olvidarLa084 } from '@/lib/fue-diagnostico-server'
import { POST } from './route'

const PREGUNTA = { id: 'q1', type: 'true_false', topic: 't1', topicName: 'Fuerza', question: '¿Cierto?', explanation: '', correctAnswer: true }

function responder(t: string): unknown {
  if (t.includes('information_schema') && t.includes('fue_diagnostico')) {
    if (m.fallaLaColumna) throw new Error('sin conexión')
    return m.columna ? [{ '?column?': 1 }] : []
  }
  if (t.startsWith('SELECT id FROM users WHERE id')) return [{ id: 'u' }]
  if (t.includes('SELECT q.questions')) return [{ questions: [PREGUNTA] }]
  if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
    return [{ id: 12, classroom_id: 4, opens_at: null, due_at: m.venceEl, max_attempts: null, classroom_status: 'open', solo_user_id: null, solo_invitacion_id: null, tipo: m.tipo, questions: [], quiz_id: 5, teacher_program_id: 31, subject_name: 'Física', selected_topics: [] }]
  }
  if (t.includes('FROM quiz_attempts')) return [{ used: 0, attempts_used: 0 }]
  if (t.startsWith("SELECT to_jsonb(q) ->> 'tipo' AS tipo FROM teacher_quizzes q")) return [{ tipo: m.tipo }]
  if (t.includes('nextval')) return [{ id: 777 }]
  return []
}

const entregar = () =>
  POST(
    new Request('http://x/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Física', mode: 'practico', topics: [{ id: 't1', name: 'Fuerza' }], totalQuestions: 1, correctAnswers: 1, ungradedAnswers: 0, score: 10, passed: true, assignmentId: 12,
        questions: [PREGUNTA], answers: [{ questionId: 'q1', seleccionServidor: { type: 'true_false', value: true } }],
      }),
    }),
  )

const marcas = () => m.guardadas.filter((t) => t.includes('SET fue_diagnostico = TRUE'))

beforeEach(() => {
  olvidarLa084()
  Object.assign(m, { tipo: 'diagnostico', columna: true, fallaLaColumna: false, guardadas: [], venceEl: null })
})

describe('EQD1.4 · marcar el intento', () => {
  it('un diagnóstico queda marcado, en la misma transacción que el intento', async () => {
    expect((await entregar()).status).toBe(200)
    expect(m.guardadas.some((t) => t.includes('INSERT INTO quiz_attempts'))).toBe(true)
    expect(marcas()).toHaveLength(1)
  })

  it('la entrega tardía de un diagnóstico recién cerrado también queda marcada', async () => {
    m.venceEl = new Date(Date.now() - 60_000)
    expect((await entregar()).status).toBe(200)
    expect(marcas()).toHaveLength(1)
  })

  it('una tarea no se marca', async () => {
    m.tipo = 'tarea'
    expect((await entregar()).status).toBe(200)
    expect(marcas()).toEqual([])
  })

  it.each([
    ['sin la 084', { columna: false }],
    ['si no se puede saber si está', { fallaLaColumna: true }],
  ])('%s se guarda igual, sin nombrar la columna', async (_caso, estado) => {
    Object.assign(m, estado)
    expect((await entregar()).status).toBe(200)
    expect(m.guardadas.some((t) => t.includes('INSERT INTO quiz_attempts'))).toBe(true)
    expect(m.guardadas.join(' ')).not.toContain('fue_diagnostico')
  })
})
