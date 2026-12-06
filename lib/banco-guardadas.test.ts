import { describe, expect, it } from 'vitest'
import { aplicarEdicion, copiaParaTarea, huellaDePregunta, validarPregunta } from '@/lib/banco-guardadas'
import { sumarDelBanco } from '@/lib/banco'

const mc = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['3', '8', '5'], correctAnswer: 1, explanation: 'El 8 es par.', topic: 't1', topicName: 'Pares', id: 'q9' }

describe('validarPregunta', () => {
  it('acepta una pregunta válida y le saca el id', () => {
    const q = validarPregunta(mc)!
    expect(q.question).toBe('¿Cuál es par?')
    expect(q).not.toHaveProperty('id')
  })
  it('rechaza lo que no es una pregunta', () => {
    expect(validarPregunta(null)).toBeNull()
    expect(validarPregunta({ type: 'inventado', question: 'x', explanation: '' })).toBeNull()
    expect(validarPregunta({ ...mc, question: '  ' })).toBeNull()
    expect(validarPregunta({ ...mc, question: 'x'.repeat(25_000) })).toBeNull()
  })
})

describe('huellaDePregunta', () => {
  it('es igual para la misma pregunta reescrita con otras mayúsculas o espacios', () => {
    expect(huellaDePregunta({ ...mc, question: '  ¿CUÁL es par? ' })).toBe(huellaDePregunta(mc))
  })
})

describe('aplicarEdicion', () => {
  it('cambia enunciado, opciones, respuesta y explicación sin tocar el original', () => {
    const original = validarPregunta(mc)!
    const antes = structuredClone(original)
    const nueva = aplicarEdicion(original, { enunciado: '¿Cuál es impar?', opciones: ['3', '8'], correcta: 0, explicacion: 'El 3 es impar.' })!
    expect(nueva).toMatchObject({ question: '¿Cuál es impar?', options: ['3', '8'], correctAnswer: 0, explanation: 'El 3 es impar.' })
    expect(original).toEqual(antes)
  })
  it('rechaza una correcta que no existe', () => {
    const original = validarPregunta(mc)!
    expect(aplicarEdicion(original, { correcta: 7 })).toBeNull()
    expect(aplicarEdicion(original, { opciones: ['a', 'b'] })).not.toBeNull()
    expect(aplicarEdicion(original, { opciones: ['a'] })).toBeNull()
  })
  it('rechaza opciones vacías o demasiadas, y edición de opciones en un tipo que no las tiene', () => {
    const original = validarPregunta(mc)!
    expect(aplicarEdicion(original, { opciones: ['a', ''] })).toBeNull()
    expect(aplicarEdicion(original, { opciones: Array.from({ length: 9 }, (_, i) => `o${i}`) })).toBeNull()
    const vf = validarPregunta({ type: 'true_false', question: '2 es par', correctAnswer: true, explanation: '' })!
    expect(aplicarEdicion(vf, { opciones: ['a', 'b'] })).toBeNull()
    expect(aplicarEdicion(vf, { correcta: false })).toMatchObject({ correctAnswer: false })
  })
  it('varias correctas, numérica y respuesta corta', () => {
    const mr = validarPregunta({ type: 'multiple_response', question: 'Pares', options: ['1', '2', '4'], correctAnswers: [1], explanation: '' })!
    expect(aplicarEdicion(mr, { correcta: [2, 1] })).toMatchObject({ correctAnswers: [1, 2] })
    expect(aplicarEdicion(mr, { correcta: [5] })).toBeNull()
    const num = validarPregunta({ type: 'numeric', question: '6x7', correctAnswer: 42, explanation: '', fraccion: { numerador: 1, denominador: 2 } })!
    const n2 = aplicarEdicion(num, { correcta: 43 })!
    expect(n2.correctAnswer).toBe(43)
    expect(n2).not.toHaveProperty('fraccion')
    const sa = validarPregunta({ type: 'short_answer', question: 'Capital', acceptedAnswers: ['Lima'], explanation: '' })!
    expect(aplicarEdicion(sa, { correcta: ['Lima', 'lima'] })).toMatchObject({ acceptedAnswers: ['Lima', 'lima'] })
    expect(aplicarEdicion(sa, { correcta: [] })).toBeNull()
  })
})

describe('editar en el banco no cambia las tareas ya armadas', () => {
  it('una tarea que usó la pregunta queda igual después de editar la guardada', () => {
    const guardada = validarPregunta(mc)!
    const tarea = sumarDelBanco([copiaParaTarea(guardada)], []) as Record<string, unknown>[]
    const fotoDeLaTarea = structuredClone(tarea)
    const editada = aplicarEdicion(guardada, { enunciado: 'Otra cosa', correcta: 0 })!
    expect(editada.question).toBe('Otra cosa')
    expect(tarea).toEqual(fotoDeLaTarea)
    expect(tarea[0]).not.toBe(guardada)
    expect((tarea[0].options as string[])).not.toBe(guardada.options)
  })
})
