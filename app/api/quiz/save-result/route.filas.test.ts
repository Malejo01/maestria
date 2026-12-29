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
let checkDeLaBase: { def: string }[] = []

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta = { texto: strings.join('?').replace(/\s+/g, ' ').trim(), valores }
      return {
        consulta,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          return Promise.resolve(consulta.texto.includes('nextval') ? [{ id: 31 }] : consulta.texto.startsWith('SELECT id FROM users WHERE id') ? [{ id: 'u' }] : consulta.texto.includes('pg_constraint') ? checkDeLaBase : []).then(ok, mal)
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
  checkDeLaBase = []
})

// Los siete tipos Moodle que faltaban (los otros cinco están arriba): los 12 de QuestionType.
const tiposMoodle = [
  { type: 'matching', questionId: 'm1', questionText: 'Unir', isCorrect: true, pairs: [{ left: 'a', right: '1' }, { left: 'b', right: '2' }], selectedRights: ['1', '2'], topicName: 'Unir' },
  { type: 'ordering', questionId: 'o1', questionText: 'Ordenar', isCorrect: false, items: ['uno', 'dos', 'tres'], selectedOrder: [1, 0, 2], topicName: 'Orden', explanation: 'Primero uno' },
  { type: 'gapselect', questionId: 'g1', questionText: 'Completar', isCorrect: true, text: 'El [[1]] es [[2]]', choices: ['cielo', 'azul'], selectedChoices: [0, 1], topicName: 'Huecos' },
  { type: 'ddwtos', questionId: 'd1', questionText: 'Arrastrar', isCorrect: false, text: 'El [[1]] es [[2]]', choices: ['sol', 'amarillo'], selectedChoices: [1, 0], topicName: 'Huecos' },
  { type: 'missing_word', questionId: 'w1', questionText: 'Palabra', isCorrect: true, text: 'Un [[1]] grande', options: ['perro', 'gato'], selectedAnswer: 0, correctAnswer: 0, topicName: 'Palabras' },
  { type: 'calculated', questionId: 'c1', questionText: 'Calcular', isCorrect: true, formula: 'a+b', valores: { a: 1, b: 2 }, correctAnswer: 3, tolerance: 0.1, selectedValue: 3, topicName: 'Cálculo' },
  { type: 'essay', questionId: 'e1', questionText: 'Ensayo', isCorrect: false, selectedText: 'Mi texto, con "comillas" y {llaves}', rubrica: [{ criterio: 'Claridad', puntos: 2 }], topicName: 'Ensayo' },
]

describe('LS484 · filas de quiz_answers', () => {
  it('los 12 tipos de QuestionType (los cinco de arriba más los siete de Moodle) guardan las mismas filas', async () => {
    const res = await POST(pedido([...respuestas, ...tiposMoodle]))
    expect(res.status).toBe(200)
    expect(enTransaccion[0].filter((c) => c.texto.includes('INSERT INTO quiz_answers'))).toHaveLength(1)
    const filas = filasGuardadas(enTransaccion[0])
    expect(new Set(filas.map((f) => f.question_type))).toEqual(new Set(['multiple_choice', 'true_false', 'numeric', 'short_answer', 'multiple_response', ...tiposMoodle.map((t) => t.type)]))
    expect(filas).toMatchSnapshot()
  })

  it('válvula de la 042: sin la 042, los tipos Moodle caen a short_answer con el tipo real en el payload', async () => {
    checkDeLaBase = [{ def: "CHECK ((question_type = ANY (ARRAY['multiple_choice'::text, 'short_answer'::text, 'true_false'::text, 'numeric'::text])))" }]
    const res = await POST(pedido([...respuestas, ...tiposMoodle]))
    expect(res.status).toBe(200)
    const filas = filasGuardadas(enTransaccion[0])
    expect(filas.map((f) => f.question_type)).not.toContain('essay')
    expect(filas.filter((f) => (f.answer_payload as { tipo?: string } | null)?.tipo).length).toBe(8)
    expect(filas).toMatchSnapshot()
  })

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
