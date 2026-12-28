import { describe, expect, it } from 'vitest'
import { clavesCambiadas } from './clave-cambiada'
import type { Question } from './types'

const cambioAlgunaClave = (antes: Question[], despues: Question[]) => {
  const r = clavesCambiadas(antes, despues)
  return r.recorregibles.size + r.distintas > 0
}

const q = (extra: object) => ({ id: 'q1', question: '¿Cuánto?', topic: 't', topicName: 'T', explanation: '', ...extra }) as unknown as Question
const cambia = (antes: object, despues: object) => cambioAlgunaClave([q(antes)], [q({ ...antes, ...despues })])

describe('EQC13.1 · si cambió la respuesta correcta', () => {
  const opcion = { type: 'multiple_choice', options: ['9', '4', '5'], correctAnswer: 0 }
  it.each([
    ['opción múltiple', opcion, { correctAnswer: 1 }],
    ['el texto de la correcta', opcion, { options: ['4', '7', '5'] }],
    ['verdadero o falso', { type: 'true_false', correctAnswer: true }, { correctAnswer: false }],
    ['numérica', { type: 'numeric', correctAnswer: 9 }, { correctAnswer: 4 }],
    ['corta', { type: 'short_answer', acceptedAnswers: ['nueve'] }, { acceptedAnswers: ['cuatro'] }],
    ['varias correctas', { type: 'multiple_response', options: ['a', 'b', 'c'], correctAnswers: [0, 1] }, { correctAnswers: [0, 2] }],
    ['emparejar', { type: 'matching', pairs: [{ left: 'a', right: '1' }] }, { pairs: [{ left: 'a', right: '2' }] }],
    ['ordenar', { type: 'ordering', items: ['a', 'b'] }, { items: ['b', 'a'] }],
    ['huecos', { type: 'gapselect', text: 'El [[1]].', choices: ['sol', 'mar'] }, { choices: ['mar', 'sol'] }],
    ['palabra faltante', { type: 'missing_word', text: 'El [[1]].', options: ['sol', 'mar'], correctAnswer: 0 }, { correctAnswer: 1 }],
    ['calculada', { type: 'calculated', correctAnswer: 3, tolerance: 0 }, { correctAnswer: 4 }],
    ['el margen de una calculada', { type: 'calculated', correctAnswer: 3, tolerance: 0 }, { tolerance: 0.1 }],
    ['el margen de una numérica', { type: 'numeric', correctAnswer: 9 }, { tolerance: 1 }],
    ['pedir la fracción irreducible', { type: 'numeric', correctAnswer: 0.75, fraccion: { numerador: 3, denominador: 4 } }, { exigeIrreducible: true }],
    ['admitir el número mixto', { type: 'numeric', correctAnswer: 1.5, fraccion: { numerador: 3, denominador: 2 } }, { admiteMixto: true }],
  ])('sí: %s', (_nombre, antes, despues) => expect(cambia(antes, despues)).toBe(true))

  it.each([
    ['el enunciado', opcion, { question: 'Otro' }],
    ['una opción incorrecta', opcion, { options: ['9', '6', '5'] }],
    ['el orden de las opciones, con la misma correcta', opcion, { options: ['4', '9', '5'], correctAnswer: 1 }],
    ['el texto alrededor de un hueco', { type: 'gapselect', text: 'El [[1]].', choices: ['sol', 'mar'] }, { text: 'Sale el [[1]].' }],
    ['un distractor de huecos', { type: 'ddwtos', text: 'El [[1]].', choices: ['sol', 'mar'] }, { choices: ['sol', 'río'] }],
    ['reordenar las opciones de varias correctas', { type: 'multiple_response', options: ['a', 'b', 'c'], correctAnswers: [0, 1] }, { options: ['c', 'b', 'a'], correctAnswers: [1, 2] }],
    ['reordenar los pares', { type: 'matching', pairs: [{ left: 'a', right: '1' }, { left: 'b', right: '2' }] }, { pairs: [{ left: 'b', right: '2' }, { left: 'a', right: '1' }] }],
    ['reordenar las respuestas aceptadas', { type: 'short_answer', acceptedAnswers: ['nueve', '9'] }, { acceptedAnswers: ['9', 'nueve'] }],
    ['escribir el margen en cero', { type: 'numeric', correctAnswer: 9 }, { tolerance: 0, exigeIrreducible: false }],
    ['la rúbrica de un ensayo', { type: 'essay', rubrica: [{ criterio: 'a' }] }, { rubrica: [{ criterio: 'b' }] }],
  ])('no: %s', (_nombre, antes, despues) => expect(cambia(antes, despues)).toBe(false))

  it('una pregunta nueva o quitada no cuenta', () => {
    expect(cambioAlgunaClave([q(opcion)], [q({ ...opcion, id: 'q2', correctAnswer: 1 })])).toBe(false)
  })
})
