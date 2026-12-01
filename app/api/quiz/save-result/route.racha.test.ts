import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AD1 · Un diagnóstico no es una nota: al guardarlo NO se anota en la racha
 * (no suma ni la corta). Una tarea común sí.
 */
interface Consulta {
  texto: string
  valores: unknown[]
}

const m = vi.hoisted(() => ({
  ejecutadas: [] as { texto: string; valores: unknown[] }[],
  transacciones: 0,
  /** Lo que pasa en el servidor, por test. */
  asignacion: { due_at: null as Date | null, tipo: 'diagnostico' as string | null },
  intentos: 1,
  responder: null as null | ((c: { texto: string; valores: unknown[] }) => unknown),
  anotar: vi.fn(async () => ({ racha: 3 })),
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
    {
      transaction: vi.fn(async () => {
        m.transacciones += 1
        return []
      }),
    },
  )
  return { sql }
})
vi.mock('@/lib/mail-practico-server', () => ({ avisarQuePractico: vi.fn(async () => null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/racha-server', () => ({ anotarIntentoEnLaRacha: m.anotar }))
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
        due_at: m.asignacion.due_at,
        max_attempts: 1,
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
  if (t.includes('FROM quiz_attempts')) return [{ used: m.intentos, attempts_used: m.intentos }]
  if (t.includes("to_jsonb(q) ->> 'tipo'")) return [{ tipo: m.asignacion.tipo }]
  if (t.includes('nextval')) return [{ id: 777 }]
  return []
}


function entregar(extra: Record<string, unknown> = {}) {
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
        ...extra,
      }),
    }),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  m.ejecutadas = []
  m.transacciones = 0
  m.intentos = 0
  m.asignacion = { due_at: null, tipo: 'diagnostico' }
})

describe('save-result y la racha (AD1)', () => {
  it('un DIAGNÓSTICO guarda el intento y NO anota la racha', async () => {
    const res = await entregar()
    expect(res.status).toBe(200)
    expect(m.transacciones).toBe(1)
    expect(m.anotar).not.toHaveBeenCalled()
    expect((await res.json()).racha ?? null).toBeNull()
  })

  it('un diagnóstico desaprobado tampoco corta la racha (no se anota nada)', async () => {
    await entregar({ answers: MAL })
    expect(m.anotar).not.toHaveBeenCalled()
  })

  it('una TAREA común sí anota la racha, con el usuario y si aprobó', async () => {
    m.asignacion = { due_at: null, tipo: 'tarea' }
    expect((await entregar()).status).toBe(200)
    expect(m.anotar).toHaveBeenCalledTimes(1)
    expect(m.anotar).toHaveBeenCalledWith('alumno-1', true)
  })

  it('una tarea desaprobada también anota (la racha vuelve a cero)', async () => {
    m.asignacion = { due_at: null, tipo: 'tarea' }
    await entregar({ answers: MAL })
    expect(m.anotar).toHaveBeenCalledWith('alumno-1', false)
  })

  it('una tarea de antes de la 027 (sin tipo) anota la racha como siempre', async () => {
    m.asignacion = { due_at: null, tipo: null }
    await entregar()
    expect(m.anotar).toHaveBeenCalledTimes(1)
  })

  it('una práctica libre (sin tarea) anota la racha y ni mira el tipo', async () => {
    await entregar({ assignmentId: undefined })
    expect(m.anotar).toHaveBeenCalledTimes(1)
    expect(m.ejecutadas.some((c) => c.texto.includes("->> 'tipo'"))).toBe(false)
  })
})
