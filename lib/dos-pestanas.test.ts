import { describe, expect, it } from 'vitest'
import { armarBorrador, cargarBorrador, type Almacen } from './borrador-cuestionario'
import { guardarSumando, leerEntrega, marcarEntrega, olvidarEntrega, sumarDeOtraPestana, unirRespuestas } from './dos-pestanas'
import type { Answer, Question, QuizConfig } from './types'

const p = (id: string) => ({ id, type: 'multiple_choice', question: id, options: ['a', 'b'] }) as unknown as Question
const preguntas = [p('q1'), p('q2'), p('q3'), p('q4')]
const r = (questionId: string, selectedAnswer = 0, extra: Partial<Answer> = {}) => ({ type: 'multiple_choice', questionId, selectedAnswer, isCorrect: true, ...extra }) as unknown as Answer
const config = { subject: 's', subjectName: 'S', topics: [], mode: 'practico', assignmentId: 12 } as unknown as QuizConfig
const almacen = (): Almacen => {
  const m = new Map<string, string>()
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }
}
const borrador = (answers: Answer[], questions = preguntas) => armarBorrador({ config, questions, answers, currentIndex: answers.length, startedAt: null }, { ahora: new Date() })!
const ids = (a: { questionId: string }[]) => a.map((x) => x.questionId)

describe('unirRespuestas', () => {
  it('junta las de las dos; de una misma pregunta vale la que ya estaba guardada', () => {
    const unidas = unirRespuestas([r('q1', 1), r('q3', 1)], [r('q1', 0), r('q2', 0)])
    expect(ids(unidas)).toEqual(['q1', 'q2', 'q3'])
    expect((unidas[0] as { selectedAnswer: number }).selectedAnswer).toBe(0)
  })
  it('una corregida reemplaza a la guardada sin corregir (el reintento de la corrección)', () => {
    const [queda] = unirRespuestas([r('q1', 1)], [r('q1', 1, { gradingStatus: 'ungraded', isCorrect: false })])
    expect(queda.gradingStatus).toBeUndefined()
  })
})

describe('guardarSumando', () => {
  it('no borra lo que guardó la otra pestaña', () => {
    const a = almacen()
    guardarSumando(a, 'ana', borrador([r('q1'), r('q2'), r('q3')]))
    guardarSumando(a, 'ana', borrador([r('q4')]))
    expect(ids(cargarBorrador(a, 'ana', 'tarea-12')!.answers)).toEqual(['q1', 'q2', 'q3', 'q4'])
  })
  it('si las preguntas cambiaron, lo viejo no se mezcla', () => {
    const a = almacen()
    guardarSumando(a, 'ana', borrador([r('q1')]))
    guardarSumando(a, 'ana', borrador([r('z1')], [p('z1'), p('z2')]))
    expect(ids(cargarBorrador(a, 'ana', 'tarea-12')!.answers)).toEqual(['z1'])
  })
})

describe('sumarDeOtraPestana', () => {
  const estado = (answers: Answer[], currentIndex: number) => ({ questions: preguntas, answers, currentIndex })
  it('sin nada nuevo, nada cambia', () => {
    expect(sumarDeOtraPestana(estado([r('q1')], 1), [r('q1')])).toBeNull()
  })
  it('la pregunta en pantalla sigue si no la respondieron, y las que faltan quedan después', () => {
    const s = sumarDeOtraPestana(estado([], 0), [r('q2'), r('q3')])!
    expect(ids(s.answers)).toEqual(['q2', 'q3'])
    expect(s.questions.map((q) => q.id)).toEqual(['q2', 'q3', 'q1', 'q4'])
    expect(s.questions[s.currentIndex].id).toBe('q1')
    expect(s.todas).toBe(false)
  })
  it('si la respondieron allá, se pasa a la primera que falta', () => {
    const s = sumarDeOtraPestana(estado([], 0), [r('q1')])!
    expect(s.questions[s.currentIndex].id).toBe('q2')
  })
  it('avisa cuando allá ya se respondió todo', () => {
    expect(sumarDeOtraPestana(estado([], 0), preguntas.map((q) => r(q.id)))!.todas).toBe(true)
  })
})

describe('la marca de entregada', () => {
  it('se escribe, se lee y se saca, por persona y tarea', () => {
    const a = almacen()
    expect(leerEntrega(a, 'ana', 'tarea-12')).toBeNull()
    marcarEntrega(a, 'ana', 'tarea-12', 'intento-1')
    expect(leerEntrega(a, 'ana', 'tarea-12')).toBe('intento-1')
    expect(leerEntrega(a, 'beto', 'tarea-12')).toBeNull()
    olvidarEntrega(a, 'ana', 'tarea-12', 'otro-intento')
    expect(leerEntrega(a, 'ana', 'tarea-12')).toBe('intento-1')
    olvidarEntrega(a, 'ana', 'tarea-12', 'intento-1')
    expect(leerEntrega(a, 'ana', 'tarea-12')).toBeNull()
  })
  it('sin almacenamiento no rompe', () => {
    expect(() => marcarEntrega(null, 'ana', 'tarea-12', 'x')).not.toThrow()
    expect(leerEntrega(null, 'ana', 'tarea-12')).toBeNull()
  })
})

describe('donde no se suma', () => {
  it('en la práctica el borrador se guarda como siempre', () => {
    const a = almacen()
    const practica = (answers: Answer[]) => armarBorrador({ config: { ...config, assignmentId: undefined }, questions: preguntas, answers, currentIndex: 1, startedAt: null }, { ahora: new Date() })!
    guardarSumando(a, 'ana', practica([r('q1', 1), r('q2')]))
    guardarSumando(a, 'ana', practica([r('q1', 0)]))
    expect(cargarBorrador(a, 'ana', 'practica')!.answers).toEqual([r('q1', 0)])
  })
  it('con ids repetidos no junta dos preguntas distintas', () => {
    const dos = [p('q1'), { ...p('q1'), question: 'otra' } as Question]
    const a = almacen()
    guardarSumando(a, 'ana', borrador([r('q1', 1)], dos))
    guardarSumando(a, 'ana', borrador([r('q1', 0)], dos))
    expect(cargarBorrador(a, 'ana', 'tarea-12')!.answers).toEqual([r('q1', 0)])
    expect(sumarDeOtraPestana({ questions: dos, answers: [], currentIndex: 0 }, [r('q1')])).toBeNull()
  })
})
