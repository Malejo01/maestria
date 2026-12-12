import { describe, expect, it } from 'vitest'
import { resultadoDelClienteValido } from './resultado-del-cliente'

const bueno = { subject: 'Matemática', mode: 'practico', topics: [{ id: 't1', name: 'Fracciones' }], totalQuestions: 5, correctAnswers: 3, ungradedAnswers: 0, score: 6, answers: [{ questionId: 'q1' }] }
const libre = { conTarea: false }

describe('LS365 · resultadoDelClienteValido', () => {
  it('un resultado normal pasa, en práctica libre y en tarea', () => {
    expect(resultadoDelClienteValido(bueno, libre)).toBe(true)
    expect(resultadoDelClienteValido({ ...bueno, topics: ['Fracciones'], score: 7.5 }, libre)).toBe(true)
    expect(resultadoDelClienteValido({ subject: 'x', answers: [] }, { conTarea: true })).toBe(true)
  })

  it('en práctica libre exige las cifras: enteros de 0 a 500 y una nota de 0 a 10', () => {
    for (const malo of [{ totalQuestions: undefined }, { totalQuestions: '5' }, { totalQuestions: -1 }, { totalQuestions: 1.5 }, { totalQuestions: 99999999999 }, { totalQuestions: { a: 1 } }, { correctAnswers: NaN }, { correctAnswers: 501 }, { ungradedAnswers: -2 }, { score: 11 }, { score: -1 }, { score: '7' }, { score: null }, { score: Infinity }]) {
      expect(resultadoDelClienteValido({ ...bueno, ...malo } as never, libre), JSON.stringify(malo)).toBe(false)
    }
  })

  it('en una tarea las cifras del cliente no cuentan (se recalculan), pero los textos sí', () => {
    expect(resultadoDelClienteValido({ ...bueno, totalQuestions: 'x', score: 'y' }, { conTarea: true })).toBe(true)
    expect(resultadoDelClienteValido({ ...bueno, subject: 'x'.repeat(1_000_000) }, { conTarea: true })).toBe(false)
  })

  it('los textos son cortos y del tipo que van', () => {
    for (const malo of [{ subject: 'x'.repeat(301) }, { subject: { a: 1 } }, { subject: 5 }, { mode: 'x'.repeat(51) }, { mode: ['a'] }, { topics: 'x'.repeat(301) }, { topics: [{ name: 'x'.repeat(301) }] }, { topics: [5] }, { topics: [null] }, { topics: Array.from({ length: 101 }, () => 'a') }, { topics: [{ name: { a: 1 } }] }]) {
      expect(resultadoDelClienteValido({ ...bueno, ...malo } as never, libre), JSON.stringify(malo).slice(0, 60)).toBe(false)
    }
  })

  it('answers: un arreglo de hasta 500 entradas y 1 MB', () => {
    expect(resultadoDelClienteValido({ ...bueno, answers: 'x' }, libre)).toBe(false)
    expect(resultadoDelClienteValido({ ...bueno, answers: { a: 1 } }, libre)).toBe(false)
    expect(resultadoDelClienteValido({ ...bueno, answers: Array.from({ length: 501 }, () => ({})) }, libre)).toBe(false)
    expect(resultadoDelClienteValido({ ...bueno, answers: [{ texto: 'x'.repeat(1_000_001) }] }, libre)).toBe(false)
    expect(resultadoDelClienteValido({ ...bueno, answers: [{ texto: 'x'.repeat(100_000) }] }, libre)).toBe(true)
  })
})

describe('LS365 · sin ninguna cifra', () => {
  it('un cuerpo vacío no es una práctica', () => {
    expect(resultadoDelClienteValido({}, { conTarea: false })).toBe(false)
  })
})
