import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * LS314 · P3 de LS309: guardar el resultado de una tarea hace menos idas y vueltas antes de responder.
 *  a) las lecturas independientes (preguntas, reveladas, feedbacks) van juntas, no una detrás de otra;
 *  b) `resolverPorAciertos` se sigue esperando antes de responder (historial y «Ya lo dominás» leen lo que escribe).
 */
const m = vi.hoisted(() => ({
  ejecutadas: [] as string[],
  llamadas: [] as string[],
  preguntas: null as null | Promise<unknown[]>,
  resolver: vi.fn(),
  puertaDeUsuarios: null as null | Promise<void>,
  sinUsuario: false,
}))

vi.mock('@/lib/db', () => {
  const responder = (t: string): unknown => {
    if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
      return [{ id: 12, classroom_id: 4, opens_at: null, due_at: null, max_attempts: 1, classroom_status: 'open', teacher_program_id: 31, quiz_id: 5, title: 'Tarea', mode: 'practico', question_count: 1, questions: [], selected_topics: [], subject_name: 'Física', solo_user_id: null, solo_invitacion_id: null }]
    }
    if (t.includes('FROM users') && m.puertaDeUsuarios) return m.puertaDeUsuarios.then(() => [{ id: 'alumno-1' }])
    if (t.includes('FROM quiz_attempts')) return [{ used: 0, attempts_used: 0 }]
    if (t.includes("to_jsonb(q) ->> 'tipo'")) return [{ tipo: 'tarea' }]
    if (t.startsWith('SELECT id FROM users WHERE id') && m.sinUsuario) return []
    if (t.startsWith('SELECT id FROM users WHERE id')) return [{ id: 'alumno-1' }]
    if (t.includes('nextval')) return [{ id: 777 }]
    return []
  }
  const sql = Object.assign(
    (strings: TemplateStringsArray) => {
      const texto = strings.join('?').replace(/\s+/g, ' ').trim()
      return {
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          m.ejecutadas.push(texto)
          return Promise.resolve().then(() => responder(texto)).then(ok, mal)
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
vi.mock('@/lib/a-reforzar-server', () => ({ resolverPorAciertos: m.resolver }))
vi.mock('@/lib/respuestas-reveladas-server', () => ({
  tieneLa057: async () => {
    m.llamadas.push('tieneLa057')
    return true
  },
  reveladasDelIntento: async () => {
    m.llamadas.push('reveladas')
    return undefined
  },
  feedbacksDelIntento: async () => {
    m.llamadas.push('feedbacks')
    return undefined
  },
}))
vi.mock('@/lib/tarea-alumno-server', async (original) => ({
  ...(await original<typeof import('@/lib/tarea-alumno-server')>()),
  preguntasDeLaTarea: async () => {
    m.llamadas.push('preguntas')
    return m.preguntas ?? []
  },
}))

import { POST } from './route'

const PREGUNTA = { id: 'q1', type: 'true_false', topic: 't1', topicName: 'Fuerza', question: '¿Cierto?', explanation: '', correctAnswer: true }
const entregar = () =>
  POST(
    new Request('http://x/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subject: 'Física', mode: 'practico', topics: [{ id: 't1', name: 'Fuerza' }], totalQuestions: 1, correctAnswers: 1,
        ungradedAnswers: 0, score: 10, assignmentId: 12, answers: [{ questionId: 'q1', seleccionServidor: { type: 'true_false', value: true } }],
      }),
    }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  m.ejecutadas = []
  m.llamadas = []
  m.preguntas = Promise.resolve([PREGUNTA])
  m.resolver.mockResolvedValue([])
  m.puertaDeUsuarios = null
})

describe('LS314 · P3a: las lecturas de la tarea van juntas', () => {
  it('las reveladas y los feedbacks se piden sin esperar a que lleguen las preguntas', async () => {
    let soltar!: (v: unknown[]) => void
    m.preguntas = new Promise((r) => (soltar = r))
    const pedido = entregar()
    // Con las preguntas todavía pendientes, ya se pidieron las otras dos.
    await vi.waitFor(() => expect(m.llamadas).toEqual(expect.arrayContaining(['preguntas', 'tieneLa057', 'reveladas', 'feedbacks'])))
    soltar([PREGUNTA])
    const res = await pedido
    expect(res.status).toBe(200)
  })

  it('sin preguntas guardadas sigue siendo 400 y no se guarda nada', async () => {
    m.preguntas = Promise.resolve([])
    const res = await entregar()
    expect(res.status).toBe(400)
    expect(m.ejecutadas.some((t) => t.includes('INSERT INTO quiz_attempts'))).toBe(false)
  })

  it('la respuesta es la de siempre', async () => {
    const res = await entregar()
    expect(await res.json()).toMatchObject({ success: true, quizAttemptId: 777, assignmentId: 12, message: 'Resultado guardado exitosamente' })
  })
})

describe('LS314 · P3b (revisor): resolverPorAciertos termina antes de responder', () => {
  it('no responde hasta que resolverPorAciertos terminó, y lo llama una vez con el alumno', async () => {
    let terminar: (v: number[]) => void = () => undefined
    m.resolver.mockReturnValue(new Promise<number[]>((r) => { terminar = r }))
    const pendiente = entregar()
    // Primero un hecho que sí ocurre (ya llegó a resolver); desde ahí, si no lo esperara, respondería enseguida.
    await vi.waitFor(() => expect(m.resolver).toHaveBeenCalled())
    const antes = await Promise.race([pendiente.then(() => 'respondio'), dejarPasar(100).then(() => 'esperando')])
    expect(antes).toBe('esperando')
    terminar([])
    const res = await pendiente
    expect(res.status).toBe(200)
    expect(m.resolver).toHaveBeenCalledTimes(1)
    expect(m.resolver).toHaveBeenCalledWith('alumno-1')
  })

  it('si resolverPorAciertos rechaza, el guardado igual responde 200 y no queda un rechazo sin atrapar', async () => {
    const sinAtrapar = vi.fn()
    process.on('unhandledRejection', sinAtrapar)
    m.resolver.mockRejectedValue(new Error('falló la revisión'))
    const res = await entregar()
    await dejarPasar(30) // el rechazo sin atrapar se avisa en una vuelta posterior
    process.off('unhandledRejection', sinAtrapar)
    expect(res.status).toBe(200)
    expect(sinAtrapar).not.toHaveBeenCalled()
  })
})

describe('LS493 · P3c: la comprobación del usuario y la reserva del id del intento van juntas', () => {
  it('con la comprobación del usuario todavía pendiente, el id del intento ya se pidió', async () => {
    let abrir!: () => void
    m.puertaDeUsuarios = new Promise<void>((r) => (abrir = r))
    const pedido = entregar()
    await vi.waitFor(() => {
      expect(m.ejecutadas.some((t) => t.includes('FROM users'))).toBe(true)
      expect(m.ejecutadas.some((t) => t.includes('nextval'))).toBe(true)
    })
    abrir()
    const res = await pedido
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ success: true, quizAttemptId: 777 })
  })

  it('EQE2.2: si el usuario no existe (la cuenta se borró), contesta «sesión vencida» y no la vuelve a crear', async () => {
    m.puertaDeUsuarios = null
    m.sinUsuario = true
    const res = await entregar()
    m.sinUsuario = false
    expect(res.status).toBe(401)
    expect((await res.json()).codigo).toBe('sesion_vencida')
    expect(m.ejecutadas.some((t) => t.includes('INSERT INTO'))).toBe(false)
  })
})
