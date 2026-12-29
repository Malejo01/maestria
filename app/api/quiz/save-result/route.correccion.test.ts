import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * EQC1.10 · En una tarea, save-result devuelve lo que guardó (nota, contadores y, por cada respuesta que el navegador
 * mandó sin calificar, cómo quedó) para que la pantalla de resultados no diga otra cosa que la base.
 */
const m = vi.hoisted(() => ({
  tipo: 'tarea' as string | null,
  preguntas: [] as unknown[],
  ejecutadas: [] as string[],
  valores: [] as unknown[][],
  /** El intento ya guardado con ese clientAttemptId (reintento). */
  previo: null as null | Record<string, unknown>,
  filas: [] as { question_id: string; is_correct: boolean | null }[],
  romper: false,
}))

vi.mock('@/lib/db', () => {
  const responder = (t: string): unknown => {
    if (t.startsWith('SELECT id FROM users WHERE id')) return [{ id: 'u' }]
    if (t.includes('client_attempt_id =')) return m.previo ? [m.previo] : []
    if (t.startsWith('SELECT score, correct_answers')) {
      if (m.romper) throw new Error('se cayó')
      return m.previo ? [{ score: '6.67', correct_answers: 2, total_questions: 3, ungraded_answers: 0 }] : []
    }
    if (t.startsWith('SELECT COALESCE(to_jsonb(q)')) return m.tipo === null ? [] : [{ tipo: m.tipo, questions: m.preguntas }]
    if (t.startsWith('SELECT question_id, is_correct FROM quiz_answers')) return m.filas
    if (t.includes('SELECT q.questions')) return [{ questions: m.preguntas }]
    if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
      return [{ id: 12, classroom_id: 4, opens_at: null, due_at: null, max_attempts: 3, classroom_status: 'open', tipo: m.tipo, solo_user_id: null, solo_invitacion_id: null }]
    }
    if (t.includes('FROM quiz_attempts')) return [{ used: 0 }]
    if (t.includes('nextval')) return [{ id: 777 }]
    return []
  }
  const sql = Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = strings.join('?').replace(/\s+/g, ' ').trim()
      return {
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          m.ejecutadas.push(texto)
          m.valores.push(valores)
          return Promise.resolve()
            .then(() => responder(texto))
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
import { CODIGO_TAREA_CAMBIADA } from '@/lib/guardado-pendiente'
import { ERRORES_API } from '@/lib/textos'

const base = { topic: 't1', topicName: 'Sumas', explanation: 'SECRETO-explicacion' }
const mc = (id: string) => ({ ...base, id, type: 'multiple_choice', question: id, options: ['uno', 'dos', 'tres'], correctAnswer: 2 })
const corta = { ...base, id: 'c', type: 'short_answer', question: '¿Por qué flota un barco?', acceptedAnswers: ['SECRETO por el empuje del agua'] }
const ensayo = { ...base, id: 'e', type: 'essay', question: 'Contá', rubrica: [] }

const elige = (questionId: string, value: number, extra: Record<string, unknown> = {}) => ({ questionId, seleccionServidor: { type: 'multiple_choice', value }, ...extra })
const sinRed = { gradingStatus: 'ungraded' }

async function guardar(answers: unknown[], extra: Record<string, unknown> = { assignmentId: 12 }) {
  const res = await POST(
    new Request('http://x/api/quiz/save-result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject: 'Física', mode: 'practico', topics: ['Sumas'], totalQuestions: answers.length, correctAnswers: 0, ungradedAnswers: 0, score: 0, answers, ...extra }),
    }),
  )
  expect(res.status).toBe(200)
  return res.json()
}

beforeEach(() => {
  m.tipo = 'tarea'
  m.preguntas = [mc('a'), mc('b'), mc('d')]
  m.ejecutadas = []
  m.valores = []
  m.previo = null
  m.filas = []
  m.romper = false
})

describe('save-result con una pregunta que «no cuenta» (EQE5.2)', () => {
  beforeEach(async () => {
    m.preguntas = [mc('a'), { ...mc('b'), noCuenta: true }, mc('d')]
    // Acá importa lo que va en la transacción: se anota como el resto.
    const { sql } = await import('@/lib/db')
    vi.mocked(sql.transaction).mockImplementationOnce((async (consultas: PromiseLike<unknown>[]) => Promise.all(consultas)) as never)
  })

  it('no entra en las cifras, se guarda con la marca y la corrección lo dice', async () => {
    const r = await guardar([elige('a', 2), elige('b', 0)])
    expect(r.correccion).toMatchObject({ correctas: 1, total: 2, nota: 5, preguntas: { b: 'no-cuenta' } })
    const i = m.ejecutadas.findIndex((t) => t.startsWith('INSERT INTO quiz_answers'))
    expect(i).toBeGreaterThan(-1)
    const payloads = m.valores[i].find((v) => Array.isArray(v) && v.some((x) => typeof x === 'string' && x.includes('noCuenta')))
    expect(payloads).toEqual([null, '{"noCuenta":true}'])
  })

  it('la transacción comprueba que las marcas no cambiaron mientras se corregía', async () => {
    await guardar([elige('a', 2)])
    const i = m.ejecutadas.findIndex((t) => t.includes('cambiaron-las-que-cuentan-'))
    expect(m.ejecutadas[i]).toContain('FOR SHARE OF q')
    expect(m.valores[i]).toContainEqual(['b'])
  })
})

describe('save-result devuelve la corrección de una tarea', () => {
  it('opción múltiple sin red: una quedó bien y otra mal', async () => {
    const r = await guardar([elige('a', 2, { isCorrect: true }), elige('b', 2, sinRed), elige('d', 0, sinRed)])
    expect(r.correccion).toEqual({ nota: 6.67, correctas: 2, total: 3, sinCalificar: 0, preguntas: { b: 'bien', d: 'mal' } })
  })

  it('una corta que de verdad queda sin calificar y un ensayo', async () => {
    m.preguntas = [mc('a'), corta, ensayo]
    const r = await guardar([
      elige('a', 2),
      { questionId: 'c', seleccionServidor: { type: 'short_answer', value: 'porque la densidad media es menor' }, ...sinRed },
      { questionId: 'e', seleccionServidor: { type: 'essay', value: 'Mi texto' }, ...sinRed },
    ])
    expect(r.correccion).toMatchObject({ correctas: 1, total: 3, sinCalificar: 2, preguntas: { c: 'sin-calificar', e: 'sin-calificar' } })
  })

  it('no revela la respuesta correcta (quedan intentos)', async () => {
    m.preguntas = [mc('a'), corta]
    const r = await guardar([elige('a', 0, sinRed), { questionId: 'c', seleccionServidor: { type: 'short_answer', value: 'ni idea de esto' }, ...sinRed }])
    expect(JSON.stringify(r)).not.toMatch(/SECRETO|correctAnswer|acceptedAnswers|tres/)
  })

  it('AK: un diagnóstico no recibe nada', async () => {
    m.tipo = 'diagnostico'
    const r = await guardar([elige('a', 2, sinRed), elige('b', 0, sinRed), elige('d', 0, sinRed)])
    expect(r).not.toHaveProperty('correccion')
    expect(Object.keys(r).sort()).toEqual(['assignmentId', 'attemptNumber', 'classroomId', 'message', 'quizAttemptId', 'success'])
  })

  it('si la base no dice de qué tipo es, tampoco (ante la duda, nada)', async () => {
    m.tipo = null
    expect(await guardar([elige('a', 2, sinRed)])).not.toHaveProperty('correccion')
  })

  it('una práctica libre responde como siempre', async () => {
    const r = await guardar([{ type: 'multiple_choice', questionId: 'a', questionText: 'a', options: ['uno'], selectedAnswer: 0, correctAnswer: 0, isCorrect: true, topic: 't1', topicName: 'Sumas' }], {})
    expect(r).not.toHaveProperty('correccion')
  })

  it('el tipo sale de la consulta que ya se hacía: ni una consulta más', async () => {
    await guardar([elige('a', 2)])
    expect(m.ejecutadas.filter((t) => t.includes("AS tipo"))).toHaveLength(1)
    expect(m.ejecutadas.find((t) => t.includes("AS tipo"))).toContain('JOIN classroom_members m')
  })
})

describe('save-result · lo que difiere de lo que mandó el navegador', () => {
  it('también informa la que el navegador daba por buena y quedó mal, y la que no se guardó', async () => {
    const r = await guardar([
      elige('a', 0, { isCorrect: true }),
      elige('b', 2, { isCorrect: true }),
      { questionId: 'd', seleccionServidor: { type: 'multiple_choice', value: null }, isCorrect: true },
    ])
    expect(r.correccion.preguntas).toEqual({ a: 'mal', d: 'mal' })
  })
})

describe('save-result · el docente saca una pregunta mientras se rinde', () => {
  const enviadas = [elige('a', 2, { isCorrect: true }), elige('b', 2, { isCorrect: true }), elige('d', 2, sinRed)]

  it('la sacada no cuenta como error ni como corregida', async () => {
    m.preguntas = [mc('a'), mc('b')]
    const r = await guardar(enviadas)
    expect(r.correccion).toEqual({ nota: 10, correctas: 2, total: 2, sinCalificar: 0, preguntas: { d: 'quitada' } })
  })

  it('en el reintento, tampoco', async () => {
    m.preguntas = [mc('a'), mc('b')]
    m.previo = { id: 501, classroom_id: 4, assignment_id: 12, attempt_number: 1 }
    m.filas = [{ question_id: 'a', is_correct: true }, { question_id: 'b', is_correct: true }]
    const r = await guardar(enviadas, { assignmentId: 12, clientAttemptId: '3f2b8c1e-7a4d-4b1e-9c2a-5d6e7f8a9b0c' })
    expect(r.correccion.preguntas).toEqual({ d: 'quitada' })
  })
})

describe('save-result · el reintento de un intento ya guardado', () => {
  const ID = '3f2b8c1e-7a4d-4b1e-9c2a-5d6e7f8a9b0c'
  const PREVIO = { id: 501, classroom_id: 4, assignment_id: 12, attempt_number: 1 }
  const enviadas = [elige('a', 2, { isCorrect: true }), elige('b', 2, sinRed), elige('d', 0, sinRed)]
  const reintentar = () => guardar(enviadas, { assignmentId: 12, clientAttemptId: ID })
  beforeEach(() => {
    m.previo = PREVIO
    m.filas = [
      { question_id: 'a', is_correct: true },
      { question_id: 'b', is_correct: true },
      { question_id: 'd', is_correct: false },
    ]
  })

  it('trae la misma corrección, armada desde lo guardado y solo para su dueño', async () => {
    const r = await reintentar()
    expect(r.duplicado).toBe(true)
    expect(r.correccion).toEqual({ nota: 6.67, correctas: 2, total: 3, sinCalificar: 0, preguntas: { b: 'bien', d: 'mal' } })
    const i = m.ejecutadas.findIndex((t) => t.startsWith('SELECT score, correct_answers'))
    expect(m.ejecutadas[i]).toContain('user_id = ?')
    expect(m.valores[i]).toEqual([501, 'alumno-1'])
    expect(m.ejecutadas.some((t) => /INSERT/i.test(t))).toBe(false)
  })

  it('lo sin calificar sigue sin calificar', async () => {
    m.filas[1].is_correct = null
    expect((await reintentar()).correccion.preguntas).toEqual({ b: 'sin-calificar', d: 'mal' })
  })

  it.each([
    ['un diagnóstico', () => (m.tipo = 'diagnostico')],
    ['la asignación borrada', () => (m.previo = { ...PREVIO, assignment_id: null })],
    ['un tipo que la base no dice', () => (m.tipo = null)],
    ['una consulta que falla', () => (m.romper = true)],
  ])('con %s no trae nada, y el reintento igual responde 200', async (_, preparar) => {
    preparar()
    const r = await reintentar()
    expect(r.duplicado).toBe(true)
    expect(r).not.toHaveProperty('correccion')
  })

  it('el guardado normal no hace esas consultas', async () => {
    m.previo = null
    await guardar([elige('a', 2)])
    expect(m.ejecutadas.some((t) => t.startsWith('SELECT score, correct_answers') || t.includes('FROM quiz_answers'))).toBe(false)
  })
})

describe('EQC1.13 · contestó solo preguntas que el docente sacó', () => {
  const pedir = (answers: unknown[]) =>
    POST(new Request('http://x/api/quiz/save-result', { method: 'POST', body: JSON.stringify({ subject: 'Física', mode: 'practico', topics: ['Sumas'], totalQuestions: answers.length, correctAnswers: 0, ungradedAnswers: 0, score: 0, assignmentId: 12, answers }) }))
  const nadaGuardado = () => expect(m.ejecutadas.filter((t) => /INSERT|UPDATE|nextval/.test(t))).toEqual([])

  it('409 con la verdad y sin guardar intento ni nota', async () => {
    m.preguntas = [mc('z')]
    const res = await pedir([elige('a', 2), elige('b', 0, sinRed)])
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: ERRORES_API.tuDocenteCambioEstaTarea, codigo: CODIGO_TAREA_CAMBIADA })
    nadaGuardado()
  })

  it.each([
    ['una pregunta que sigue, con una selección ilegible', [{ questionId: 'a', seleccionServidor: { type: 'multiple_choice', value: 99 } }]],
    ['respuestas sin id', [{ seleccionServidor: { type: 'multiple_choice', value: 0 } }]],
    ['mezcla de sacada e ilegible', [elige('z', 0), { questionId: 'a', seleccionServidor: 'x' }]],
  ])('%s: sigue siendo el 400 de siempre', async (_nombre, answers) => {
    const res = await pedir(answers)
    expect(res.status).toBe(400)
    expect((await res.json()).error).toBe(ERRORES_API.noPudimosLeerTusRespuestasVolve)
    nadaGuardado()
  })
})
