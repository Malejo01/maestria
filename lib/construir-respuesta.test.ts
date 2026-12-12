import { describe, expect, it } from 'vitest'
import { construirRespuesta } from './construir-respuesta'
import type { Question } from './types'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'

// Datos ficticios. Las preguntas se arman con lo mínimo y se tipan como Question.
const base = { id: 'q1', question: '¿Cuánto es 2 + 2?', topic: 't1', topicName: 'Sumas', explanation: 'Porque sí.' }
const q = (resto: Record<string, unknown>) => ({ ...base, ...resto }) as unknown as Question
const sel = (s: Record<string, unknown>) => s as unknown as AnswerSelection

describe('construirRespuesta', () => {
  it('opción múltiple: copia opciones, lo elegido y la correcta; sin elección guarda -1', () => {
    const pregunta = q({ type: 'multiple_choice', options: ['3', '4'], correctAnswer: 1 })
    expect(construirRespuesta(pregunta, sel({ type: 'multiple_choice', value: 1 }), true)).toMatchObject({
      type: 'multiple_choice', questionId: 'q1', questionText: '¿Cuánto es 2 + 2?', isCorrect: true, selectedAnswer: 1, correctAnswer: 1, options: ['3', '4'], topicName: 'Sumas',
    })
    expect(construirRespuesta(pregunta, sel({ type: 'multiple_choice', value: null }), false)).toMatchObject({ selectedAnswer: -1, isCorrect: false })
  })

  it('verdadero o falso: sin elección guarda false', () => {
    const pregunta = q({ type: 'true_false', correctAnswer: true })
    expect(construirRespuesta(pregunta, sel({ type: 'true_false', value: null }), false)).toMatchObject({ type: 'true_false', selectedAnswer: false, correctAnswer: true })
  })

  it('numérica: guarda el texto escrito solo si lo hay, y la fracción con su exigencia', () => {
    const pregunta = q({ type: 'numeric', correctAnswer: 0.5, tolerance: 0, fraccion: true, exigeIrreducible: true })
    const con = construirRespuesta(pregunta, sel({ type: 'numeric', value: 0.5, texto: '1/2' }), true)
    expect(con).toMatchObject({ type: 'numeric', selectedValue: 0.5, selectedText: '1/2', fraccion: true, exigeIrreducible: true })
    const sin = construirRespuesta(q({ type: 'numeric', correctAnswer: 4, tolerance: 0 }), sel({ type: 'numeric', value: null }), false)
    expect(Number.isNaN((sin as { selectedValue: number }).selectedValue)).toBe(true)
    expect(sin).not.toHaveProperty('selectedText')
    expect(sin).not.toHaveProperty('fraccion')
  })

  it('respuesta corta: gradingStatus solo viaja cuando es "ungraded"', () => {
    const pregunta = q({ type: 'short_answer', acceptedAnswers: ['cuatro'] })
    expect(construirRespuesta(pregunta, sel({ type: 'short_answer', value: 'cuatro' }), true, 'graded')).not.toHaveProperty('gradingStatus')
    expect(construirRespuesta(pregunta, sel({ type: 'short_answer', value: 'x' }), false, 'ungraded')).toMatchObject({ gradingStatus: 'ungraded', isCorrect: false, selectedText: 'x' })
  })

  it('varias correctas, emparejamiento y ordenamiento copian lo de la pregunta y lo elegido', () => {
    expect(construirRespuesta(q({ type: 'multiple_response', options: ['a', 'b'], correctAnswers: [0] }), sel({ type: 'multiple_response', value: [0, 1] }), false))
      .toMatchObject({ type: 'multiple_response', selectedAnswers: [0, 1], correctAnswers: [0] })
    expect(construirRespuesta(q({ type: 'matching', pairs: [{ left: 'a', right: 'b' }] }), sel({ type: 'matching', value: ['b'] }), true))
      .toMatchObject({ type: 'matching', selectedRights: ['b'] })
    expect(construirRespuesta(q({ type: 'ordering', items: ['x', 'y'] }), sel({ type: 'ordering', value: [1, 0] }), false))
      .toMatchObject({ type: 'ordering', selectedOrder: [1, 0] })
  })

  it('gapselect y ddwtos conservan su tipo de la pregunta (y aceptan la selección del otro)', () => {
    const pregunta = q({ type: 'ddwtos', text: 'El [[1]] es', choices: ['sol'] })
    expect(construirRespuesta(pregunta, sel({ type: 'gapselect', value: [0] }), true)).toMatchObject({ type: 'ddwtos', selectedChoices: [0], choices: ['sol'] })
  })

  it('calculada y palabra faltante', () => {
    expect(construirRespuesta(q({ type: 'calculated', formula: 'a+b', valores: { a: 1, b: 2 }, correctAnswer: 3, tolerance: 0 }), sel({ type: 'calculated', value: 3, texto: '3' }), true))
      .toMatchObject({ type: 'calculated', selectedValue: 3, selectedText: '3', correctAnswer: 3 })
    expect(construirRespuesta(q({ type: 'missing_word', text: 'El _ sale', options: ['sol'], correctAnswer: 0 }), sel({ type: 'missing_word', value: null }), false))
      .toMatchObject({ type: 'missing_word', selectedAnswer: -1 })
  })

  it('ensayo: nunca queda corregido; se limpia el texto', () => {
    const r = construirRespuesta(q({ type: 'essay', rubrica: [] }), sel({ type: 'essay', value: '  hola\r\nchau  ' }), true)
    expect(r).toMatchObject({ type: 'essay', isCorrect: false, gradingStatus: 'ungraded', selectedText: 'hola\nchau' })
  })

  it('si el tipo de la selección no es el de la pregunta, falla', () => {
    expect(() => construirRespuesta(q({ type: 'numeric', correctAnswer: 1, tolerance: 0 }), sel({ type: 'true_false', value: true }), false)).toThrow('Selection type does not match question type')
  })
})
