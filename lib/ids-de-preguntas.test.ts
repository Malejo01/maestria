/** EQB16.1 · Preguntas con id repetido dentro de una tarea guardada. */
import { describe, it, expect } from 'vitest'
import { copiaParaTarea } from './banco-copia'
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

  it('deja como está lo que no es una pregunta y un id que no es texto', () => {
    const entrada = [null, 'x', { id: 'q1' }, { id: 7 }]
    expect(conIdsUnicos(entrada)).toBe(entrada)
  })

  it('a las que no tienen id les da el de su lugar, sin pisar otro ni mover los que ya están', () => {
    expect(ids(conIdsUnicos([{ question: 'a' }, { id: '' }]))).toEqual(['q-0', 'q-1'])
    expect(ids(conIdsUnicos([{ id: 'q1' }, { question: 'a' }, { id: 'q-1' }, { id: 'q1' }]))).toEqual(['q1', 'q-2', 'q-1', 'q1-2'])
    const una = conIdsUnicos([{ question: 'a' }])
    expect(conIdsUnicos(una)).toBe(una)
  })
})

describe('lectura de una tarea guardada', () => {
  it('una tarea armada solo con preguntas del banco tiene un id por pregunta', () => {
    const copia = copiaParaTarea({ id: 'q1', type: 'true_false', question: '¿1/2 = 2/4?', correctAnswer: true })
    expect(ids(preguntasGuardadas([copia, copia]))).toEqual(['q-0', 'q-1'])
    expect(preguntasDelCuestionario([copia], [])[0]).not.toHaveProperty('idAnterior')
  })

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
