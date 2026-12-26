import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * EQC1.10 · En una tarea, save-result devuelve lo que guardó (nota, contadores y, por cada respuesta que el navegador
 * mandó sin calificar, cómo quedó) para que la pantalla de resultados no diga otra cosa que la base.
 */
const m = vi.hoisted(() => ({ tipo: 'tarea' as string | null, preguntas: [] as unknown[], ejecutadas: [] as string[] }))

vi.mock('@/lib/db', () => {
  const responder = (t: string): unknown => {
    if (t.includes('SELECT q.questions')) return [{ questions: m.preguntas }]
    if (t.includes('FROM classroom_assignments a') && t.includes('JOIN classroom_members m')) {
      return [{ id: 12, classroom_id: 4, opens_at: null, due_at: null, max_attempts: 3, classroom_status: 'open', tipo: m.tipo, solo_user_id: null, solo_invitacion_id: null }]
    }
    if (t.includes('FROM quiz_attempts')) return [{ used: 0 }]
    if (t.includes('nextval')) return [{ id: 777 }]
    return []
  }
  const sql = Object.assign(
    (strings: TemplateStringsArray) => {
      const texto = strings.join('?').replace(/\s+/g, ' ').trim()
      return {
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          m.ejecutadas.push(texto)
          return Promise.resolve(responder(texto)).then(ok, mal)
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
})

describe('save-result devuelve la corrección de una tarea', () => {
  it('opción múltiple sin red: una quedó bien y otra mal', async () => {
    const r = await guardar([elige('a', 2), elige('b', 2, sinRed), elige('d', 0, sinRed)])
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
