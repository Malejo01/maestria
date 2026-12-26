/** EQB16.1 · Preguntas con id repetido dentro de una tarea guardada. */
import { describe, it, expect } from 'vitest'
import { conIdsUnicos } from './ids-de-preguntas'
import { preguntasGuardadas } from './tarea-alumno-server'
import { marcasDeLaApp, preguntasDelCuestionario } from './diagnostico-resultados'

const ids = (ps: { id?: unknown }[]) => ps.map((p) => p.id)

describe('conIdsUnicos', () => {
  it('la primera conserva su id; las siguientes pasan a -2, -3', () => {
    expect(ids(conIdsUnicos([{ id: 'q1' }, { id: 'q2' }, { id: 'q1' }, { id: 'q1' }]))).toEqual(['q1', 'q2', 'q1-2', 'q1-3'])
  })

  it('sin repetidos devuelve lo mismo, sin tocar', () => {
    const entrada = [{ id: 'q1' }, { id: 'q2' }]
    expect(conIdsUnicos(entrada)).toBe(entrada)
  })

  it('no le quita el id a una pregunta que ya se llamaba así, esté antes o después', () => {
    expect(ids(conIdsUnicos([{ id: 'q1' }, { id: 'q1' }, { id: 'q1-2' }]))).toEqual(['q1', 'q1-3', 'q1-2'])
  })

  it('es idempotente y no muta la entrada', () => {
    const entrada = [{ id: 'q1' }, { id: 'q1' }]
    const una = conIdsUnicos(entrada)
    expect(conIdsUnicos(una)).toBe(una)
    expect(ids(entrada)).toEqual(['q1', 'q1'])
  })

  it('deja como están lo que no es una pregunta y las que no tienen id', () => {
    const entrada = [null, { question: 'a' }, { question: 'b' }, 'x']
    expect(conIdsUnicos(entrada)).toBe(entrada)
  })
})

describe('lectura de una tarea guardada', () => {
  it('preguntasGuardadas entrega ids únicos', () => {
    expect(ids(preguntasGuardadas([{ id: 'q1', type: 'true_false' }, { id: 'q1', type: 'true_false' }]))).toEqual(['q1', 'q1-2'])
  })

  it('diagnóstico: cada pregunta toma su respuesta, sea de antes o de después de separar los ids', () => {
    const preguntas = preguntasDelCuestionario([{ id: 'q1' }, { id: 'q1' }], [])
    expect(ids(preguntas)).toEqual(['q1', 'q1-2'])
    const despues = [
      { questionId: 'q1', questionIndex: 0, isCorrect: true },
      { questionId: 'q1-2', questionIndex: 1, isCorrect: false },
    ]
    expect(marcasDeLaApp(preguntas, despues)).toEqual(['bien', 'mal'])
    const antes = [
      { questionId: 'q1', questionIndex: 0, isCorrect: true },
      { questionId: 'q1', questionIndex: 1, isCorrect: false },
    ]
    expect(marcasDeLaApp(preguntas, antes)).toEqual(['bien', 'mal'])
  })
})
