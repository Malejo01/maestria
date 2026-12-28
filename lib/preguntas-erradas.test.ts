import { describe, expect, it } from 'vitest'
import { agruparErradas, armarPreguntasErradas, clavesDeLasErradas, temasDeLasErradas } from '@/lib/preguntas-erradas'

describe('CE7a · armarPreguntasErradas', () => {
  it('opción múltiple de antes de la 013: sale de options / selected_answer / correct_answer', () => {
    const [p] = armarPreguntasErradas([
      { id: 1, question_text: '¿Capital de Francia?', question_type: 'multiple_choice', options: ['Roma', 'París', 'Lima'], selected_answer: 0, correct_answer: 1, answer_payload: null, topic_name: 'Capitales' },
    ])
    expect(p).toEqual({ id: 1, consigna: '¿Capital de Francia?', marco: 'A) Roma', correcta: 'B) París', tema: 'Capitales' })
  })

  it('tipo sin dato (columna vacía) se toma como opción múltiple', () => {
    const [p] = armarPreguntasErradas([{ id: 2, question_text: 'x', question_type: null, options: ['a', 'b'], selected_answer: 1, correct_answer: 0, answer_payload: null }])
    expect(p.marco).toBe('B) b')
    expect(p.correcta).toBe('A) a')
  })

  it('opción múltiple con todo en answer_payload', () => {
    const [p] = armarPreguntasErradas([
      { id: 3, question_text: 'q', question_type: 'multiple_choice', options: null, selected_answer: null, correct_answer: null, answer_payload: { options: ['uno', 'dos'], selectedAnswer: 1, correctAnswer: 0 } },
    ])
    expect(p.marco).toBe('B) dos')
    expect(p.correcta).toBe('A) uno')
  })

  it('verdadero o falso y numérica salen del payload', () => {
    const [vf, num] = armarPreguntasErradas([
      { id: 4, question_text: 'La Tierra es plana', question_type: 'true_false', answer_payload: { selectedAnswer: true, correctAnswer: false } },
      { id: 5, question_text: '2 + 2', question_type: 'numeric', answer_payload: { selectedValue: 5, correctAnswer: 4 } },
    ])
    expect(vf.marco).toBe('Verdadero')
    expect(vf.correcta).toBe('Falso')
    expect(num.marco).toBe('5')
    expect(num.correcta).toBe('4')
  })

  it('deja afuera las cortas y las largas, y lo que no tiene consigna', () => {
    const filas = armarPreguntasErradas([
      { id: 6, question_text: 'corta', question_type: 'short_answer', answer_payload: { selectedText: 'x' } },
      { id: 7, question_text: 'larga', question_type: 'essay', answer_payload: { selectedText: 'x' } },
      { id: 8, question_text: '', question_type: 'multiple_choice', options: ['a'], selected_answer: 0, correct_answer: 0 },
      { id: 9, question_text: 'ok', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1 },
    ])
    expect(filas.map((f) => f.id)).toEqual([9])
  })

  it('sin lo que marcó (no respondió) lo dice vacío, sin romper', () => {
    const [p] = armarPreguntasErradas([{ id: 10, question_text: 'q', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: -1, correct_answer: 1 }])
    expect(p.marco).toBe('')
    expect(p.correcta).toBe('B) b')
  })

  it('CH3 · verdadero o falso sin payload: falta el dato, no se inventa «Falso»', () => {
    const [p] = armarPreguntasErradas([{ id: 11, question_text: 'q', question_type: 'true_false', options: [], selected_answer: null, correct_answer: null, answer_payload: null }])
    expect(p.sinDato).toBe(true)
    expect(p.marco).toBe('')
    expect(p.correcta).toBe('')
  })

  it('CH3 · numérica sin payload (o con {}): falta el dato', () => {
    const filas = armarPreguntasErradas([
      { id: 12, question_text: '2+2', question_type: 'numeric', answer_payload: null },
      { id: 13, question_text: '3+3', question_type: 'numeric', answer_payload: {} },
    ])
    expect(filas.map((f) => f.sinDato)).toEqual([true, true])
  })

  it('CH3 · opción múltiple sin selección sigue siendo «no respondió», sin sinDato', () => {
    const [p] = armarPreguntasErradas([{ id: 14, question_text: 'q', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: null, correct_answer: 1, answer_payload: null }])
    expect(p.sinDato).toBeUndefined()
    expect(p.marco).toBe('')
    expect(p.correcta).toBe('B) b')
  })

  it('CH3 · con payload igual que hoy; formatAttemptAnswerText no cambia', async () => {
    const [p] = armarPreguntasErradas([{ id: 15, question_text: 'q', question_type: 'true_false', answer_payload: { selectedAnswer: false, correctAnswer: true } }])
    expect(p.sinDato).toBeUndefined()
    expect(p.marco).toBe('Falso')
    expect(p.correcta).toBe('Verdadero')
    const { formatAttemptAnswerText } = await import('@/components/alumno/progreso/texto-de-respuesta')
    const base = { id: 'x', question_id: '', question_text: 'q', options: [], is_correct: false, explanation: '', topic_name: '' }
    expect(formatAttemptAnswerText({ ...base, question_type: 'true_false', answer_payload: null } as never, 'selected')).toBe('Falso')
  })
})

describe('CO3 · claves de repaso', () => {
  const cuestionario = { quizId: 9, materiaId: 4, preguntas: [{ question: 'Uno' }, { question: 'Dos' }, { question: 'Tres' }] }
  const fila = (id: number, question_index: number, question_text: string) => ({ id, question_index, question_text, question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1, answer_payload: null, topic_name: 'T' })

  it('erradas de las preguntas 1, 3 y 3 (dos intentos) dan 2 claves', () => {
    const p = armarPreguntasErradas([fila(1, 0, 'Uno'), fila(2, 2, 'Tres'), fila(3, 2, 'Tres')], cuestionario)
    expect(p.map((x) => x.clave)).toEqual(['9:0', '9:2', '9:2'])
    expect(clavesDeLasErradas(p)).toEqual(['9:0', '9:2'])
    expect(temasDeLasErradas(p)).toEqual(['T'])
  })
  it('una consigna editada después de mandar no da clave', () => {
    const p = armarPreguntasErradas([fila(1, 0, 'Uno cambiada')], cuestionario)
    expect(p[0].clave).toBeUndefined()
    expect(clavesDeLasErradas(p)).toEqual([])
  })
  it('sin cuestionario de la docente, ninguna', () => {
    expect(clavesDeLasErradas(armarPreguntasErradas([fila(1, 0, 'Uno')], null))).toEqual([])
    expect(clavesDeLasErradas(armarPreguntasErradas([fila(1, 0, 'Uno')]))).toEqual([])
  })
  it('sin dato (CH3) conserva la clave', () => {
    const p = armarPreguntasErradas([{ id: 5, question_index: 1, question_text: 'Dos', question_type: 'true_false', answer_payload: null }], cuestionario)
    expect(p[0].sinDato).toBe(true)
    expect(p[0].clave).toBe('9:1')
  })
})

describe('EQB36.1 · las de desarrollo y las cortas no son «lo que erró»', () => {
  it('ni una larga, ni una corta pendiente, ni una larga guardada como corta', () => {
    const fila = (id: number, question_type: string, answer_payload: Record<string, unknown> | null = null) => ({ id, question_text: `q${id}`, question_type, answer_payload })
    expect(armarPreguntasErradas([fila(1, 'essay', { rubrica: [] }), fila(2, 'short_answer', { gradingStatus: 'ungraded' }), fila(3, 'short_answer', { tipo: 'essay' })])).toEqual([])
  })
})

describe('L17-c · una tarjeta por pregunta', () => {
  const p = (id: number, consigna: string, marco: string, correcta = 'B) 4', clave?: string) => ({ id, consigna, marco, correcta, tema: 'T', ...(clave ? { clave } : {}) })

  it('la misma pregunta en 3 intentos: una, con 3 veces y la última respuesta, venga en el orden que venga', () => {
    const filas = agruparErradas([p(20, 'q', 'A) 3', 'B) 4', '9:0'), p(30, 'q', 'C) 5', 'B) 4', '9:0'), p(10, 'q', 'D) 6', 'B) 4', '9:0')])
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject({ id: 30, marco: 'C) 5', veces: 3, clave: '9:0' })
  })

  it('sin clave junta por consigna (sin contar espacios) y la correcta, aunque cambie la letra', () => {
    const filas = agruparErradas([p(1, '¿Cuánto es  2 + 2?', 'A) 3', 'B) 4'), p(2, '¿Cuánto es 2 + 2? ', 'B) 5', 'C) 4')])
    expect(filas.map((f) => f.veces)).toEqual([2])
  })

  it('no mezcla preguntas distintas: otro signo, otra correcta u otra clave', () => {
    expect(agruparErradas([p(1, '2 + 3', 'x'), p(2, '2 - 3', 'x')])).toHaveLength(2)
    expect(agruparErradas([p(1, 'Elegí la correcta', 'x', 'A) sí'), p(2, 'Elegí la correcta', 'x', 'A) no')])).toHaveLength(2)
    expect(agruparErradas([p(1, 'q', 'x', 'y', '9:0'), p(2, 'q', 'x', 'y', '9:1')])).toHaveLength(2)
  })

  it('si la última llegó sin dato, la correcta sale de otro intento', () => {
    const [f] = agruparErradas([p(1, 'q', 'A) 3', 'B) 4', '9:0'), { ...p(2, 'q', '', '', '9:0'), sinDato: true as const }])
    expect(f).toMatchObject({ sinDato: true, correcta: 'B) 4', veces: 2 })
  })

  it('«Importadas» no es un tema para el repaso', () => {
    expect(temasDeLasErradas([{ ...p(1, 'q', 'x', 'y', '9:0'), tema: 'Importadas' }, p(2, 'r', 'x', 'y', '9:1')])).toEqual(['T'])
  })
})

describe('C391 · `veces` llega contado de la consulta', () => {
  it('una fila con veces 60 queda en 60, y dos de la misma pregunta suman', () => {
    const fila = (id: number, veces: number) => ({ id, question_index: 0, question_text: 'q', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1, veces })
    expect(agruparErradas(armarPreguntasErradas([fila(1, 60)])).map((p) => p.veces)).toEqual([60])
    expect(agruparErradas(armarPreguntasErradas([fila(1, 3), fila(2, 2)])).map((p) => p.veces)).toEqual([5])
  })
})

describe('C392 · el índice es el lugar entre las respondidas', () => {
  const cuestionario = { quizId: 9, materiaId: 4, preguntas: [{ question: 'Cero' }, { question: 'Uno' }, { question: 'Dos' }] }
  const fila = (id: number, question_index: number) => ({ id, question_index, question_text: 'Dos', question_type: 'multiple_choice', options: ['a', 'b'], selected_answer: 0, correct_answer: 1 })

  it('la misma pregunta en los índices 2 y 4: una sola, con 2 veces y su clave', () => {
    const filas = agruparErradas(armarPreguntasErradas([fila(1, 2), fila(2, 4)], cuestionario))
    expect(filas.map((p) => [p.veces, p.clave])).toEqual([[2, '9:2']])
  })

  it('una fila sola que cayó en otro lugar conserva la clave; con la consigna repetida en el cuestionario, no se adivina', () => {
    expect(armarPreguntasErradas([fila(1, 4)], cuestionario)[0].clave).toBe('9:2')
    const repetida = { ...cuestionario, preguntas: [{ question: 'Dos' }, { question: 'Dos' }] }
    expect(armarPreguntasErradas([fila(1, 4)], repetida)[0].clave).toBeUndefined()
  })
})
