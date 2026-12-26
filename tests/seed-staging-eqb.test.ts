/**
 * EQB35.3 · El seed de staging guarda las respuestas reveladas (057) con la misma forma que la app.
 * Si no, la tarea empezada de esos alumnos rompe en la pregunta 1 («Selection type does not match question type»).
 */
import { describe, expect, it } from 'vitest'
import { construirRespuesta } from '@/lib/construir-respuesta'
import { seleccionValida } from '@/lib/corregir-servidor'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import type { Question } from '@/lib/types'
import { seleccionDelSeed } from '../scripts/seed-staging-eqb'

const pregunta: Question = {
  id: 'eqb-l2-1', type: 'multiple_choice', topic: 'eqb-t3', topicName: 'Función lineal',
  question: 'EQB: ¿Cuál de estas es una función lineal?', options: ['y = x²', 'y = 2x + 1', 'y = 1/x', 'y = √x'], correctAnswer: 1, explanation: 'x',
}

const corta: Question = {
  id: 'eqb-l2-4', type: 'short_answer', topic: 'eqb-t3', topicName: 'Función lineal',
  question: 'EQB: ¿Qué significa que la pendiente sea negativa?', acceptedAnswers: ['la recta baja'], explanation: 'x',
}

describe('EQB35.3 · selección revelada del seed', () => {
  it.each([
    ['opción múltiple', pregunta, 1],
    ['respuesta corta', corta, 'la recta baja'],
  ] as const)('%s: la app la acepta y arma la respuesta con ella', (_nombre, q, valor) => {
    const seleccion = seleccionDelSeed(q, valor)
    expect(seleccionValida(q, seleccion)).toBe(true)
    const respuesta = construirRespuesta(q, seleccion as AnswerSelection, true)
    expect(respuesta).toMatchObject(q.type === 'short_answer' ? { selectedText: valor } : { selectedAnswer: valor })
  })
})
