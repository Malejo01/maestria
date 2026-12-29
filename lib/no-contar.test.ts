import { describe, expect, it } from 'vitest'
import { conservarMarcas, idsSinContar, quedaAlgunaQueCuente, sinMarcas } from './no-contar'
import { recalcularIntento, type RespuestaDelCliente } from './corregir-servidor'
import { respuestaSinClave } from './intento-sin-clave'
import { preguntasDeLaCopia } from './duplicar-tarea'
import type { Question } from './types'

const mc = (id: string, noCuenta?: boolean) =>
  ({ id, type: 'multiple_choice', question: id, options: ['a', 'b'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'T', ...(noCuenta ? { noCuenta } : {}) }) as Question
const marca = (id: string, i: number): RespuestaDelCliente => ({ questionId: id, seleccionServidor: { type: 'multiple_choice', value: i } })
const nota = (preguntas: Question[], respuestas: RespuestaDelCliente[]) => recalcularIntento(preguntas, respuestas, () => null)

describe('la cuenta al rendir con una pregunta que no cuenta', () => {
  const preguntas = [mc('q1'), mc('q2', true), mc('q3')]

  it.each([
    ['bien', [marca('q1', 0), marca('q2', 0)]],
    ['mal', [marca('q1', 0), marca('q2', 1)]],
    ['sin responder', [marca('q1', 0)]],
  ])('la marcada respondida %s no suma ni resta', (_como, respuestas) => {
    const r = nota(preguntas, respuestas)
    expect([r.total, r.correctas, r.nota, r.sinResponder]).toEqual([2, 1, 5, 1])
  })

  it('la respuesta a la marcada se guarda con la marca, y las otras no', () => {
    expect(nota(preguntas, [marca('q1', 0), marca('q2', 1)]).answers.map((a) => a.noCuenta)).toEqual([undefined, true])
  })

  it('un parcial en la marcada tampoco suma', () => {
    const corta = { id: 'c', type: 'short_answer', question: 'c', acceptedAnswers: ['x'], explanation: '', topic: 't', topicName: 'T', noCuenta: true } as Question
    const r = recalcularIntento([mc('q1'), corta], [marca('q1', 1), { questionId: 'c', selectedText: 'casi' }], () => ({ correcta: true, parcial: true }))
    expect([r.total, r.correctas, r.nota, r.sinCalificar]).toEqual([1, 0, 0, 0])
  })

  it('un ensayo marcado no queda esperando corrección en las cifras', () => {
    const ensayo = { id: 'e', type: 'essay', question: 'e', rubrica: [], explanation: '', topic: 't', topicName: 'T', noCuenta: true } as unknown as Question
    const r = recalcularIntento([mc('q1'), ensayo], [marca('q1', 0), { questionId: 'e', selectedText: 'texto' }], () => null)
    expect([r.total, r.sinCalificar, r.nota]).toEqual([1, 0, 10])
  })

  it('al volver a contarla, vuelve a la cuenta', () => {
    const r = nota(sinMarcas(preguntas), [marca('q1', 0), marca('q2', 1)])
    expect([r.total, r.correctas, r.nota]).toEqual([3, 1, 3.33])
  })
})

describe('las marcas', () => {
  it('al guardar la edición manda la guardada, no la que llega', () => {
    const r = conservarMarcas([mc('q1', true), mc('q2')], [mc('q1'), mc('q2', true), mc('q3')])
    expect(idsSinContar(r)).toEqual(['q1'])
  })

  it('no puede quedar ninguna que cuente; sin preguntas no es asunto de esta regla', () => {
    expect(quedaAlgunaQueCuente([mc('q1', true)])).toBe(false)
    expect(quedaAlgunaQueCuente([mc('q1', true), mc('q2')])).toBe(true)
    expect(quedaAlgunaQueCuente([])).toBe(true)
  })

  it('la copia de una tarea nace sin marcas', () => {
    expect(idsSinContar(preguntasDeLaCopia([mc('q1', true)]))).toEqual([])
  })

  it('con la clave oculta se sigue diciendo que no cuenta', () => {
    expect(respuestaSinClave({ question_type: 'true_false', answer_payload: { noCuenta: true, correctAnswer: true } }).answer_payload).toMatchObject({ noCuenta: true })
  })
})
