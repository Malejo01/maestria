import { describe, expect, it } from 'vitest'
import { faltanteDe, preguntaIncompletaEntre } from './pregunta-completa'

/** L47 · C587: qué le falta a una pregunta para poder llegarle a un alumno. */
const base = { id: 'q1', topic: 't', topicName: 'Tema', explanation: '', question: '¿Cuánto es?' }
const mc = { ...base, type: 'multiple_choice', options: ['4', '5'], correctAnswer: 0 }

const COMPLETAS = [
  mc,
  { ...base, type: 'true_false', correctAnswer: false },
  { ...base, type: 'numeric', correctAnswer: 0 },
  { ...base, type: 'short_answer', acceptedAnswers: ['cuatro'] },
  { ...base, type: 'multiple_response', options: ['a', 'b', 'c'], correctAnswers: [0, 2] },
  { ...base, type: 'matching', pairs: [{ left: 'a', right: '1' }] },
  { ...base, type: 'ordering', items: ['1', '2'] },
  { ...base, type: 'gapselect', text: 'a [[1]] c', choices: ['b', 'x'] },
  { ...base, type: 'ddwtos', text: 'a [[1]] c', choices: ['b'] },
  { ...base, type: 'missing_word', text: 'a [[1]]', options: ['b', 'c'], correctAnswer: 1 },
  { ...base, type: 'calculated', formula: '{a}+1', correctAnswer: 3 },
  { ...base, type: 'essay', rubrica: [] },
]

const INCOMPLETAS: [string, object, string][] = [
  ['enunciado vacío', { ...mc, question: '  \n ' }, 'Completá el enunciado.'],
  ['sin enunciado', { ...mc, question: undefined }, 'Completá el enunciado.'],
  ['la opción correcta vacía', { ...mc, options: ['4', '   '], correctAnswer: 1 }, 'Completá la opción B.'],
  ['una opción incorrecta vacía', { ...mc, options: ['4', '  '] }, 'Completá la opción B.'],
  ['varias: una incorrecta vacía', { ...base, type: 'multiple_response', options: ['a', 'b', ''], correctAnswers: [0] }, 'Completá la opción C.'],
  ['palabra faltante: un distractor vacío', { ...base, type: 'missing_word', text: 'a [[1]]', options: ['b', ''], correctAnswer: 0 }, 'Completá la opción B.'],
  ['una palabra de más vacía', { ...base, type: 'ddwtos', text: 'a [[1]]', choices: ['b', ' '] }, 'Completá la palabra de cada hueco.'],
  ['una respuesta de más vacía', { ...base, type: 'matching', pairs: [{ left: 'a', right: '1' }], distractors: [''] }, 'Completá el par 1.'],
  ['sin correcta marcada', { ...mc, correctAnswer: 7 }, 'Marcá la respuesta correcta.'],
  ['verdadero/falso sin valor', { ...base, type: 'true_false' }, 'Marcá la respuesta correcta.'],
  ['numérica sin número', { ...base, type: 'numeric', correctAnswer: null }, 'Escribí un número o una fracción, por ejemplo 5, 0,5 o 3/4.'],
  ['corta sin respuestas', { ...base, type: 'short_answer', acceptedAnswers: [' '] }, 'Completá la respuesta correcta.'],
  ['varias: ninguna marcada', { ...base, type: 'multiple_response', options: ['a', 'b'], correctAnswers: [] }, 'Marcá la respuesta correcta.'],
  ['varias: una correcta vacía', { ...base, type: 'multiple_response', options: ['a', ''], correctAnswers: [0, 1] }, 'Completá la opción B.'],
  ['un par a medias', { ...base, type: 'matching', pairs: [{ left: 'a', right: ' ' }] }, 'Completá el par 1.'],
  ['sin elementos para ordenar', { ...base, type: 'ordering', items: [] }, 'Completá los elementos en orden.'],
  ['hueco sin palabra', { ...base, type: 'gapselect', text: 'a [[1]] [[2]]', choices: ['b'] }, 'Completá la palabra de cada hueco.'],
  ['texto de huecos vacío', { ...base, type: 'ddwtos', text: ' ', choices: ['b'] }, 'Completá el texto con huecos.'],
  ['palabra faltante vacía', { ...base, type: 'missing_word', text: 'a [[1]]', options: ['', 'c'], correctAnswer: 0 }, 'Completá la opción A.'],
  ['calculada sin fórmula', { ...base, type: 'calculated', formula: ' ', correctAnswer: 3 }, 'Completá la fórmula.'],
]

describe('faltanteDe', () => {
  it.each(COMPLETAS)('no le falta nada a $type', (q) => expect(faltanteDe(q)).toBeNull())
  it.each(INCOMPLETAS)('%s', (_, q, mensaje) => expect(faltanteDe(q)?.mensaje).toBe(mensaje))
  it('dice en qué campo', () => {
    expect(faltanteDe({ ...mc, question: '' })?.campo).toBe('enunciado')
    expect(faltanteDe({ ...mc, options: ['4', ''], correctAnswer: 1 })?.campo).toBe('opcion-1')
  })
  it('las de antes de los tipos (sin `type`) se leen como lo que eran', () => {
    expect(faltanteDe({ question: '¿?', options: ['a', 'b'], correctAnswer: 1 })).toBeNull()
    expect(faltanteDe({ question: '¿?', acceptedAnswers: ['a'] })).toBeNull()
    expect(faltanteDe({ question: '', options: ['a'], correctAnswer: 0 })?.campo).toBe('enunciado')
  })
  it('basura no tira', () => {
    expect(faltanteDe(null)).not.toBeNull()
    expect(faltanteDe('x')).not.toBeNull()
  })
})

describe('preguntaIncompletaEntre', () => {
  it('dice cuál, contando desde 1', () => {
    expect(preguntaIncompletaEntre([mc, { ...mc, question: '' }])).toBe('Pregunta 2: completá el enunciado.')
    expect(preguntaIncompletaEntre([mc])).toBeNull()
  })
  it('lo que ya estaba guardado así, sin cambios, no traba el resto', () => {
    const vieja = { ...mc, id: 'v', question: '' }
    expect(preguntaIncompletaEntre([vieja, mc], [vieja])).toBeNull()
    // El orden de las claves no cuenta: el jsonb las reordena.
    expect(preguntaIncompletaEntre([Object.fromEntries(Object.entries(vieja).reverse())], [vieja])).toBeNull()
    expect(preguntaIncompletaEntre([{ ...vieja, explanation: 'otra' }], [vieja])).toMatch(/^Pregunta 1/)
  })
})

describe('emparejamiento: el campo que falta es el del lado vacío', () => {
  it.each([
    [[{ left: '', right: '1' }], 'par-0-left'],
    [[{ left: 'a', right: '1' }, { left: 'b', right: ' ' }], 'par-1-right'],
  ])('%j', (pairs, campo) => {
    expect(faltanteDe({ id: 'x', type: 'matching', question: '¿?', pairs })?.campo).toBe(campo)
  })
})
