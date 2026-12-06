import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AK · Un diagnóstico aprobado no escribe topic_mastery (no es una nota).
 * AM12 · Desde que el dominio por tema sale de quiz_attempts, nada la escribe.
 */
interface Consulta {
  texto: string
  valores: unknown[]
}

const m = vi.hoisted(() => ({
  ejecutadas: [] as { texto: string; valores: unknown[] }[],
  tipo: 'diagnostico' as string | null,
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta: Consulta = { texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }
      return {
        consulta,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          m.ejecutadas.push(consulta)
          return Promise.resolve()
            .then(() => responder(consulta))
            .then(ok, mal)
        },
      }
    },
    { transaction: vi.fn(async () => []) },
  )
  return { sql }
})
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'alumno-1', role: 'ALUMNO', isGuest: false, displayName: 'Clara', email: null }),
}))

import { POST } from './route'

/** AL0: una tarea se corrige con las preguntas de la base. */
const PREGUNTA = { id: 'q1', type: 'true_false', topic: 't1', topicName: 'Fuerza', question: '¿Cierto?', explanation: '', correctAnswer: true }
const BIEN = [{ questionId: 'q1', seleccionServidor: { type: 'true_false', value: true } }]
const MAL = [{ questionId: 'q1', seleccionServidor: { type: 'true_false', value: false } }]

function responder(c: Consulta): unknown {
  const t = c.texto
  if (t.includes('SELECT q.questions')) return [{ questions: [PREGUNTA] }]
  if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
    return [
      {
        id: 12,
        classroom_id: 4,
        opens_at: null,
        due_at: null,
        max_attempts: null,
        classroom_status: 'open',
        teacher_program_id: 31,
        quiz_id: 5,
        title: 'Diagnóstico',
        mode: 'practico',
        question_count: 1,
        questions: [],
        selected_topics: [],
        subject_name: 'Física',
        solo_user_id: null,
        solo_invitacion_id: null,
      },
    ]
  }
  if (t.includes('FROM quiz_attempts')) return [{ used: 0, attempts_used: 0 }]
  if (t.includes("to_jsonb(q) ->> 'tipo'")) return [{ tipo: m.tipo }]
  if (t.includes('nextval')) return [{ id: 777 }]
  return []
}

function entregar() {
  return POST(
    new Request('http://x/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Física',
        mode: 'practico',
        topics: [{ id: 't1', name: 'Fuerza' }],
        totalQuestions: 1,
        correctAnswers: 1,
        ungradedAnswers: 0,
        score: 10,
        assignmentId: 12,
        answers: BIEN,
      }),
    }),
  )
}

const tocoTopicMastery = () => m.ejecutadas.some((c) => c.texto.includes('topic_mastery'))

beforeEach(() => {
  m.ejecutadas = []
  m.tipo = 'diagnostico'
})

describe('topic_mastery y los diagnósticos', () => {
  it('un diagnóstico aprobado guarda el intento y no toca topic_mastery', async () => {
    expect((await entregar()).status).toBe(200)
    expect(tocoTopicMastery()).toBe(false)
  })

  it('la respuesta al alumno que rindió un diagnóstico no trae puntaje ni racha', async () => {
    const cuerpo = await (await entregar()).json()
    expect(JSON.stringify(cuerpo)).not.toMatch(/score|passed|correct|racha/i)
  })

  it('AM12: una tarea aprobada tampoco toca topic_mastery', async () => {
    m.tipo = 'tarea'
    expect((await entregar()).status).toBe(200)
    expect(tocoTopicMastery()).toBe(false)
  })
})
