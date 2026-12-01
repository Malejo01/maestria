import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * AD1 · Un diagnóstico que se cerró mientras el alumno lo rendía:
 *  - cerrado hace 30 minutos, todavía acepta la entrega (no se pierde lo respondido);
 *  - cerrado hace 3 horas, da 403 con el texto de la docente;
 *  - EMPEZARLO cerrado sigue bloqueado (GET /api/student/assignments/[id]);
 *  - una tarea común vencida sigue en 403, con su texto de siempre.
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
vi.mock('@/lib/auth-session', () => ({
  getViewer: vi.fn().mockResolvedValue({ id: 'alumno-1', role: 'ALUMNO', isGuest: false, displayName: 'Clara', email: null }),
}))

import { MIS_GRUPOS } from '@/lib/textos'
import { ASSIGNMENT_STATE_LABEL } from '@/lib/classrooms'
import { GET as abrirTarea } from '@/app/api/student/assignments/[id]/route'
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

const AHORA = new Date('2026-11-29T15:00:00Z')
const haceMin = (min: number) => new Date(AHORA.getTime() - min * 60_000)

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

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(AHORA)
  m.ejecutadas = []
  m.transacciones = 0
  m.intentos = 0
  m.asignacion = { due_at: null, tipo: 'diagnostico' }
})

describe('entregar un diagnóstico cerrado (b)', () => {
  it('cerrado hace 30 minutos: acepta la entrega y guarda el intento', async () => {
    m.asignacion.due_at = haceMin(30)
    const res = await entregar()
    expect(res.status).toBe(200)
    expect(m.transacciones).toBe(1)
  })

  it('cerrado hace 3 horas: 403 con el texto de lib/textos.ts, sin guardar', async () => {
    m.asignacion.due_at = haceMin(180)
    const res = await entregar()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(MIS_GRUPOS.seguimiento.cerradoParaEntregar)
    expect(m.transacciones).toBe(0)
    expect(m.ejecutadas.some((c) => /INSERT/i.test(c.texto))).toBe(false)
  })

  it('una tarea común vencida hace 30 minutos sigue en 403, con el texto de siempre', async () => {
    m.asignacion = { due_at: haceMin(30), tipo: 'tarea' }
    const res = await entregar()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(ASSIGNMENT_STATE_LABEL.vencida)
    expect(m.transacciones).toBe(0)
  })

  it('una tarea sin tipo (antes de la 027) vencida también: 403', async () => {
    m.asignacion = { due_at: haceMin(30), tipo: null }
    expect((await entregar()).status).toBe(403)
    expect(m.transacciones).toBe(0)
  })

  it('un diagnóstico abierto (con fecha futura) se entrega como siempre', async () => {
    m.asignacion.due_at = new Date(AHORA.getTime() + 3_600_000)
    expect((await entregar()).status).toBe(200)
  })

  // BUG ENCONTRADO: assignmentState da 'vencida' antes que 'sin_intentos', así que quien ya
  // entregó su único intento (max_attempts 1) puede volver a entregar durante las 2 h de margen
  // y guarda un 2.º intento. El margen es para quien lo estaba rindiendo, no para repetir.
  it('quien ya gastó su cupo NO puede entregar otra vez dentro del margen (max_attempts 1, 1 intento usado)', async () => {
    m.intentos = 1
    m.asignacion.due_at = haceMin(30)
    const res = await entregar()
    expect(res.status).toBe(403)
    expect(m.transacciones).toBe(0)
  })
})

describe('empezar un diagnóstico cerrado sigue bloqueado', () => {
  const abrir = () => abrirTarea(new Request('http://x'), { params: Promise.resolve({ id: '12' }) })

  it('cerrado hace 30 minutos: no se puede ABRIR para empezar (403, vencida), aunque sí entregar el que ya se estaba rindiendo', async () => {
    m.asignacion.due_at = haceMin(30)
    const res = await abrir()
    expect(res.status).toBe(403)
    expect((await res.json()).state).toBe('vencida')
  })

  it('abierto: se abre', async () => {
    m.asignacion.due_at = new Date(AHORA.getTime() + 3_600_000)
    expect((await abrir()).status).toBe(200)
  })
})
