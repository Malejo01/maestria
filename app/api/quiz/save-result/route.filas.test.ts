import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'
import { olvidarLaBaseAceptaElTipo } from '@/lib/tipos-moodle-server'

/**
 * LS484 · las respuestas de un intento se guardan con UN solo INSERT. Este test fija las filas que se
 * escriben (columna por columna) para un intento con todos los tipos de pregunta: lo que se guardaba con
 * un INSERT por respuesta tiene que quedar idéntico con el INSERT único. Las filas esperadas salen del
 * código de antes.
 */

interface Consulta {
  texto: string
  valores: unknown[]
}
const enTransaccion: Consulta[][] = []

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta = { texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }
      return {
        consulta,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          return Promise.resolve(consulta.texto.includes('nextval') ? [{ id: 31 }] : []).then(ok, mal)
        },
      }
    },
    {
      transaction: vi.fn(async (consultas: { consulta: Consulta }[]) => {
        enTransaccion.push(consultas.map((c) => c.consulta))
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

/** Las filas que escribe el/los INSERT a quiz_answers, sea uno por fila (valores sueltos) o uno solo (arreglos en paralelo). */
function filasGuardadas(consultas: Consulta[]) {
  const columnas = ['quiz_attempt_id', 'question_index', 'question_id', 'question_text', 'question_type', 'options', 'selected_answer', 'correct_answer', 'answer_payload', 'is_correct', 'explanation', 'topic_name']
  const filas: Record<string, unknown>[] = []
  for (const c of consultas.filter((q) => q.texto.includes('INSERT INTO quiz_answers'))) {
    const porFila = Array.isArray(c.valores[1])
    const n = porFila ? (c.valores[1] as unknown[]).length : 1
    for (let i = 0; i < n; i++) {
      filas.push(
        Object.fromEntries(
          columnas.map((col, k) => {
            const v = c.valores[k]
            const valor = Array.isArray(v) ? v[i] : v
            return [col, col === 'options' || col === 'answer_payload' ? (valor == null ? null : JSON.parse(String(valor))) : valor ?? null]
          }),
        ),
      )
    }
  }
  return filas
}

const respuestas = [
  { type: 'multiple_choice', questionId: 'q1', questionText: '2+2', isCorrect: true, options: ['3', '4'], selectedAnswer: 1, correctAnswer: 1, topicName: 'Sumas', explanation: 'Porque sí' },
  { type: 'true_false', questionId: 'q2', questionText: 'El cielo es azul', isCorrect: false, selectedAnswer: false, correctAnswer: true, topicName: 'Cielo' },
  { type: 'numeric', questionId: 'q3', questionText: '6/8', isCorrect: true, selectedValue: 0.75, correctAnswer: 0.75, tolerance: 0.01, selectedText: '6/8', fraccion: { n: 3, d: 4 }, exigeIrreducible: true, topicName: 'Fracciones', explanation: 'Simplificá' },
  { type: 'numeric', questionId: 'q4', questionText: 'x', isCorrect: false, selectedValue: 2, correctAnswer: 3, forma: 'factorizacion', topicName: 'Factorización' },
  { type: 'short_answer', questionId: 'q5', questionText: 'Capital', isCorrect: true, selectedText: 'Bs As', acceptedAnswers: ['Buenos Aires'], correccionIa: { motivo: 'abreviatura' }, topicName: 'Geo' },
  { type: 'short_answer', questionId: 'q6', questionText: 'Río', isCorrect: false, selectedText: 'Paraná', acceptedAnswers: ['Paraná'], gradingStatus: 'ungraded', topicName: 'Geo' },
  { type: 'multiple_response', questionId: 'q7', questionText: '¿Rasgos?', isCorrect: false, options: ['A', 'B', 'C'], selectedAnswers: [0], correctAnswers: [0, 2], topicName: 'Cultura' },
  { type: 'short_answer', questionText: 'Sin id ni tema', isCorrect: true, selectedText: 'x', acceptedAnswers: ['x'] },
]

function pedido(answers: unknown[]) {
  return new Request('http://localhost/api/quiz/save-result', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'Mixta', mode: 'practico', topics: [{ id: 't1', name: 'Varios' }], totalQuestions: answers.length, correctAnswers: 4, ungradedAnswers: 1, score: 5, answers }),
  })
}

beforeEach(() => {
  olvidarLaBaseAceptaElTipo()
  enTransaccion.length = 0
})

describe('LS484 · filas de quiz_answers', () => {
  it('un intento con todos los tipos guarda las mismas filas, y los INSERT a quiz_answers son uno solo', async () => {
    const res = await POST(pedido(respuestas))
    expect(res.status).toBe(200)
    const inserts = enTransaccion[0].filter((c) => c.texto.includes('INSERT INTO quiz_answers'))
    expect(inserts).toHaveLength(1)
    expect(filasGuardadas(enTransaccion[0])).toMatchSnapshot()
  })

  it('un intento sin respuestas no inserta filas', async () => {
    await POST(pedido([]))
    expect(filasGuardadas(enTransaccion[0] ?? [])).toEqual([])
  })
})
