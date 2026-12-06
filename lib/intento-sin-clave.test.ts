import { describe, expect, it } from 'vitest'
import { respuestaSinClave } from './intento-sin-clave'

describe('respuestaSinClave', () => {
  it('borra la clave y la explicación de una pregunta cerrada y deja lo elegido', () => {
    const r = respuestaSinClave({
      correct_answer: 'B',
      explanation: 'porque sí',
      answer_payload: { selectedAnswer: 'A', correctAnswer: 'B', explanation: 'x', options: ['A', 'B'] },
    })
    expect(r.correct_answer).toBeNull()
    expect(r.explanation).toBe('')
    expect(r.answer_payload).toEqual({ selectedAnswer: 'A' })
  })

  it('AQ7 · conserva la devolución del ensayo corregido', () => {
    const correccion = { nota: 8, comentario: 'Muy bien' }
    const r = respuestaSinClave({
      question_type: 'essay',
      correct_answer: null,
      explanation: '',
      answer_payload: { texto: 'mi ensayo', estadoDeCorreccion: 'corregida', correccion, correctAnswer: 'secreto' },
    })
    expect(r.answer_payload).toMatchObject({ estadoDeCorreccion: 'corregida', correccion })
    expect(JSON.stringify(r)).not.toContain('secreto')
  })
  it('AQ7 · fuera de un ensayo, la corrección no pasa (aunque el payload la traiga)', () => {
    const r = respuestaSinClave({
      question_type: 'short_answer',
      correct_answer: 'clave',
      answer_payload: { selectedText: 'hola', estadoDeCorreccion: 'corregida', correccion: { devolucion: 'Era «clave»' } },
    })
    expect(r.answer_payload).toEqual({ selectedText: 'hola' })
  })

  it('AQ7 · un ensayo guardado como short_answer con tipo essay conserva la devolución', () => {
    const r = respuestaSinClave({ question_type: 'short_answer', answer_payload: { tipo: 'essay', estadoDeCorreccion: 'corregida', correccion: { nota: 7 } } })
    expect(r.answer_payload).toMatchObject({ estadoDeCorreccion: 'corregida', correccion: { nota: 7 } })
  })
})
