import { describe, expect, it } from 'vitest'
import { aplicarEdicion, copiaParaTarea, validarPregunta } from '@/lib/banco-guardadas'
import { huellaDePregunta } from '@/lib/banco-huella'
import { sumarDelBanco } from '@/lib/banco'

const mc = { type: 'multiple_choice', question: '¿Cuál es par?', options: ['3', '8', '5'], correctAnswer: 1, explanation: 'El 8 es par.', topic: 't1', topicName: 'Pares', id: 'q9' }

describe('copiaParaTarea sin la marca del banco (BB1)', () => {
  it('no se lleva `revisar`', () => {
    const c = copiaParaTarea({ id: 'x', type: 'true_false', question: 'q', explanation: '', correctAnswer: true, revisar: { motivo: 'verificador_dice_mal' } })
    expect(c).not.toHaveProperty('revisar')
    expect(c).not.toHaveProperty('id')
  })
})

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

describe('tema vacío', () => {
  it('«Unknown Topic» y «unknown» que rellena quizSchema quedan vacíos', () => {
    const q = validarPregunta({ type: 'multiple_choice', question: 'x', options: ['a', 'b'], correctAnswer: 0, explanation: '' })!
    expect(q.topicName).toBe('')
    expect(q.topic).toBe('')
  })
})

describe('huellaDePregunta', () => {
  it('es igual para la misma pregunta reescrita con otras mayúsculas o espacios', () => {
    expect(huellaDePregunta({ ...mc, question: '  ¿CUÁL es par? ' })).toBe(huellaDePregunta(mc))
  })
  it('distingue el mismo enunciado con otras opciones o tipo, y enunciados largos que sólo difieren al final', () => {
    expect(huellaDePregunta({ ...mc, options: ['3', '9', '5'] })).not.toBe(huellaDePregunta(mc))
    expect(huellaDePregunta({ ...mc, type: 'multiple_response' })).not.toBe(huellaDePregunta(mc))
    const largo = 'palabra '.repeat(80)
    expect(huellaDePregunta({ ...mc, question: largo + 'uno' })).not.toBe(huellaDePregunta({ ...mc, question: largo + 'dos' }))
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
    // Editar sólo el enunciado (o mandar el mismo número) no borra la fracción.
    expect(aplicarEdicion(num, { enunciado: '¿6 por 7?' })).toHaveProperty('fraccion')
    expect(aplicarEdicion(num, { correcta: 42 })).toHaveProperty('fraccion')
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

describe('LS404 · aplicarEdicion sin caracteres de control', () => {
  const original = { type: 'multiple_choice', question: '¿Cuánto es 2+2?', options: ['3', '4'], correctAnswer: 1, explanation: 'Suma', topicName: 'Suma', topic: 'Suma' }
  it('rechaza un control en el enunciado, la explicación y las opciones', () => {
    expect(aplicarEdicion(original, { enunciado: '¿Cuánto\u0000 es?' })).toBeNull()
    expect(aplicarEdicion(original, { explicacion: 'Se suma\u007F' })).toBeNull()
    expect(aplicarEdicion(original, { opciones: ['3', '4\u0000'] })).toBeNull()
    expect(aplicarEdicion(original, { opciones: ['3', '4\n5'] })).toBeNull()
  })
  it('el enunciado y la explicación admiten saltos de línea; las opciones, no', () => {
    expect(aplicarEdicion(original, { enunciado: 'Primera línea\nSegunda' })).not.toBeNull()
    expect(aplicarEdicion(original, { explicacion: 'Paso 1\nPaso 2' })).not.toBeNull()
  })
  it('las respuestas aceptadas de una respuesta corta no llevan controles', () => {
    const corta = validarPregunta({ type: 'short_answer', question: '¿Capital de Francia?', acceptedAnswers: ['París'], explanation: '' })!
    expect(aplicarEdicion(corta, { correcta: ['Pa\u0000rís'] })).toBeNull()
    expect(aplicarEdicion(corta, { correcta: ['París', 'Paris'] })).not.toBeNull()
  })
})

describe('LS404 · validarPregunta saca los caracteres de control', () => {
  it('limpia el enunciado, las opciones y la explicación, y deja los saltos de línea', () => {
    const q = validarPregunta({ type: 'multiple_choice', question: 'Línea 1\nLínea\u0000 2', options: ['3\u0007', '4'], correctAnswer: 1, explanation: 'Se\u007F suma' })!
    expect(q.question).toBe('Línea 1\nLínea 2')
    expect(q.options).toEqual(['3', '4'])
    expect(q.explanation).toBe('Se suma')
  })
  it('un enunciado que era sólo controles es una pregunta inválida', () => {
    expect(validarPregunta({ type: 'true_false', question: '\u0000\u0007', correctAnswer: true })).toBeNull()
  })
})
