import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS272 · El tope de intentos se hace cumplir en la base, no solo en una lectura previa.
 *
 * Antes: la ruta contaba los intentos, calculaba `attempt_number` y después insertaba. Dos entregas simultáneas del mismo alumno
 * (con distinto `clientAttemptId`) contaban lo mismo, las dos pasaban y se guardaban dos intentos con un tope de uno.
 * Ahora, dentro de la misma transacción del intento: un candado por (tarea, alumno) al principio y, al final, una comprobación que
 * falla (y deshace todo) si ya hay más intentos que el tope. Mientras la primera no termina, la segunda espera el candado.
 */
interface Consulta {
  texto: string
  valores: unknown[]
}

const m = vi.hoisted(() => ({
  transacciones: [] as Consulta[][],
  fallar: null as unknown,
  /** Lo que devuelve la transacción, una entrada por consulta (como el driver). Vacío = el doble de siempre. */
  resultados: [] as unknown[],
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta: Consulta = { texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }
      return {
        consulta,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          return Promise.resolve()
            .then(() => responder(consulta))
            .then(ok, mal)
        },
      }
    },
    {
      transaction: vi.fn(async (consultas: { consulta: Consulta }[]) => {
        if (m.fallar) throw m.fallar
        m.transacciones.push(consultas.map((c) => c.consulta))
        return m.resultados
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

import { ASSIGNMENT_STATE_LABEL } from '@/lib/classrooms'
import { POST } from './route'

const PREGUNTA = { id: 'q1', type: 'true_false', topic: 't1', topicName: 'Fuerza', question: '¿Cierto?', explanation: '', correctAnswer: true }
const BIEN = [{ questionId: 'q1', seleccionServidor: { type: 'true_false', value: true } }]

function responder(c: Consulta): unknown {
  const t = c.texto
  if (t.startsWith('SELECT id FROM users WHERE id')) return [{ id: 'u' }]
  if (t.includes('SELECT q.questions')) return [{ questions: [PREGUNTA] }]
  if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
    return [{ id: 12, classroom_id: 4, opens_at: null, due_at: null, max_attempts: 1, classroom_status: 'open', solo_user_id: null, solo_invitacion_id: null }]
  }
  if (t.includes('FROM quiz_attempts')) return [{ used: 0, attempts_used: 0 }]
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
  m.transacciones = []
  m.fallar = null
  m.resultados = []
})

describe('save-result · el tope de intentos lo hace cumplir la transacción', () => {
  it('un intento de una tarea arranca con el candado por (tarea, alumno) y termina con la comprobación del tope', async () => {
    const res = await entregar()
    expect(res.status).toBe(200)
    const [consultas] = m.transacciones
    expect(consultas[0].texto).toContain('pg_advisory_xact_lock')
    expect(consultas[0].valores.map(String).join('|')).toContain('12')
    expect(consultas[0].valores.map(String).join('|')).toContain('alumno-1')
    const ultima = consultas[consultas.length - 1]
    expect(ultima.texto).toContain('max_attempts')
    expect(ultima.texto).toContain('FROM quiz_attempts')
    // el INSERT del intento va entre los dos
    expect(consultas.findIndex((c) => c.texto.includes('INSERT INTO quiz_attempts'))).toBeGreaterThan(0)
  })

  it('con el tope ya alcanzado por otra entrega simultánea, la transacción falla y la ruta contesta 403 «sin intentos», no 500', async () => {
    m.fallar = Object.assign(new Error('division by zero'), { code: '22012' })
    const res = await entregar()
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe(ASSIGNMENT_STATE_LABEL.sin_intentos)
  })

  it('la práctica libre no lleva candado ni comprobación (no tiene tope)', async () => {
    const res = await entregar({ assignmentId: undefined, answers: [{ type: 'true_false', questionId: 'q1', questionText: 'x', isCorrect: true, selectedAnswer: true, correctAnswer: true, topicName: 'Fuerza', explanation: '' }] })
    expect(res.status).toBe(200)
    const [consultas] = m.transacciones
    expect(consultas.some((c) => c.texto.includes('pg_advisory_xact_lock'))).toBe(false)
    expect(consultas.some((c) => c.texto.includes('max_attempts'))).toBe(false)
  })

  it('otro error de la base no se disfraza de «sin intentos»', async () => {
    m.fallar = Object.assign(new Error('se cortó'), { code: '57P01' })
    const res = await entregar()
    expect(res.status).toBe(500)
  })
})

/**
 * LS282 · Con un tope de más de un intento, el número del intento también se calcula dentro de la transacción, después del candado.
 * Antes salía del conteo de antes del candado: dos entregas simultáneas leían el mismo conteo y quedaban dos intentos con el mismo número.
 */
describe('save-result · el número del intento se calcula después del candado', () => {
  it('un intento de una tarea: [candado, INSERT, UPDATE del número, respuestas…, comprobación del tope]', async () => {
    const res = await entregar()
    expect(res.status).toBe(200)
    const [consultas] = m.transacciones
    expect(consultas[0].texto).toContain('pg_advisory_xact_lock')
    expect(consultas[1].texto).toContain('INSERT INTO quiz_attempts')
    const numero = consultas[2]
    expect(numero.texto).toContain('UPDATE quiz_attempts')
    expect(numero.texto).toContain('MAX(attempt_number)')
    expect(numero.texto).toContain('COUNT(*)')
    expect(numero.texto).toMatch(/id <>/) // no se cuenta a sí mismo
    expect(numero.texto).toContain('RETURNING attempt_number')
    expect(numero.valores).toEqual(expect.arrayContaining([12, 'alumno-1', 777]))
  })

  it('devuelve el número que dio la base (RETURNING), no el del conteo de antes del candado', async () => {
    // El conteo previo dice 0 usados (attemptNumber 1), pero la otra entrega ya había guardado el 1: la base dice 2.
    m.resultados = [[], [], [{ attempt_number: 2 }]]
    const res = await entregar()
    expect(res.status).toBe(200)
    expect((await res.json()).attemptNumber).toBe(2)
  })

  it('si la base no devuelve el número (doble sin resultados), queda el del conteo', async () => {
    const res = await entregar()
    expect((await res.json()).attemptNumber).toBe(1)
  })

  it('la práctica libre no calcula ningún número', async () => {
    const res = await entregar({ assignmentId: undefined, answers: [{ type: 'true_false', questionId: 'q1', questionText: 'x', isCorrect: true, selectedAnswer: true, correctAnswer: true, topicName: 'Fuerza', explanation: '' }] })
    expect(res.status).toBe(200)
    expect(m.transacciones[0].some((c) => c.texto.includes('UPDATE quiz_attempts'))).toBe(false)
    expect((await res.json()).attemptNumber).toBeNull()
  })
})
