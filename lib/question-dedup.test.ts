import { describe, expect, it } from 'vitest'
import { normalizeQuestionText, numericSignature, plantillaDePregunta, plantillasParecidas } from './question-dedup'

describe('normalizeQuestionText', () => {
  it('ignores case, LaTeX and punctuation', () => {
    expect(normalizeQuestionText('¿Cuál es el resultado de $7^2$?'))
      .toBe(normalizeQuestionText('cual es el resultado de 7 2'))
  })

  it('does NOT catch the same exercise reworded — that is what numericSignature is for', () => {
    const a = normalizeQuestionText('Si calculamos el cuadrado de 7, es decir 7², ¿qué número obtenemos?')
    const b = normalizeQuestionText('¿Cuál es el resultado de 7²?')
    expect(a).not.toBe(b)
  })
})

describe('numericSignature', () => {
  const topic = { topic: 'potenciacion', topicName: 'Potenciación' }

  it('matches the same exercise across question types', () => {
    const shortAnswer = numericSignature({
      ...topic,
      question: 'Si calculamos el cuadrado de 7, es decir 7², ¿qué número obtenemos?',
    })
    const multipleChoice = numericSignature({ ...topic, question: '¿Cuál es el resultado de 7²?' })

    expect(shortAnswer).not.toBeNull()
    expect(shortAnswer).toBe(multipleChoice)
  })

  it('treats the LaTeX and the superscript spellings as the same exercise', () => {
    expect(numericSignature({ ...topic, question: '¿Cuánto es $7^2$?' }))
      .toBe(numericSignature({ ...topic, question: '¿Cuánto es 7²?' }))
  })

  it('keeps different operations on the same numbers apart', () => {
    expect(numericSignature({ ...topic, question: '¿Cuánto es 7 + 2?' }))
      .not.toBe(numericSignature({ ...topic, question: '¿Cuánto es 7 - 2?' }))
  })

  it('keeps different numbers apart', () => {
    expect(numericSignature({ ...topic, question: '¿Cuál es el resultado de 7²?' }))
      .not.toBe(numericSignature({ ...topic, question: '¿Cuál es el resultado de 8²?' }))
  })

  it('does not collide across topics', () => {
    expect(numericSignature({ topic: 'potenciacion', question: 'Con 7 y 2' }))
      .not.toBe(numericSignature({ topic: 'fracciones', question: 'Con 7 y 2' }))
  })

  it('ignores the order the numbers appear in', () => {
    expect(numericSignature({ ...topic, question: 'Sumá 2 y 15' }))
      .toBe(numericSignature({ ...topic, question: 'Sumá 15 y 2' }))
  })

  it('returns null for a statement with no numbers', () => {
    expect(numericSignature({ ...topic, question: '¿Qué es una potencia?' })).toBeNull()
  })
})

describe('AU6b · plantillas parecidas dentro de una generación', () => {
  const P = (question: string, topic = 'ecuaciones') => plantillaDePregunta({ question, topic })!

  it('agarra la misma plantilla con otros números', () => {
    const a = P('Marcela piensa un número, lo multiplica por 3 y al resultado le suma 5. Obtiene 20. ¿Qué número pensó Marcela?')
    const b = P('Marcela piensa un número, lo multiplica por 4 y al resultado le suma 7. Obtiene 31. ¿Qué número pensó Marcela?')
    expect(plantillasParecidas(a, b)).toBe(true)
  })
  it('no junta preguntas distintas aunque compartan alguna palabra', () => {
    const a = P('Marcela piensa un número, lo multiplica por 3 y al resultado le suma 5. Obtiene 20. ¿Qué número pensó?')
    const b = P('¿Cuál es la pendiente de la recta que pasa por los puntos (1, 2) y (3, 8) en el plano cartesiano?')
    expect(plantillasParecidas(a, b)).toBe(false)
  })
  it('no junta temas distintos', () => {
    const t = 'Marcela piensa un número, lo multiplica por 3 y al resultado le suma 5. Obtiene 20. ¿Qué número pensó?'
    expect(plantillasParecidas(P(t, 'ecuaciones'), P(t, 'fracciones'))).toBe(false)
  })
  it('un enunciado corto no tiene plantilla', () => {
    expect(plantillaDePregunta({ question: '¿Cuánto es 2 + 2?' })).toBeNull()
  })
})
