import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db', () => ({ sql: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { paraReponer, type ContextoDelBanco } from './programas-compartidos-banco-practica'

const ctx: ContextoDelBanco = {
  programaId: 1,
  temario: [{ id: 'u', name: 'Límites', topics: [{ id: 't', name: 'Límite de una función' }] }],
  unidades: [],
  area: null,
  subject: 'Análisis',
}

const emitida = (type: string) => ({ pregunta: { type, question: `¿Pregunta de ${type}?`, topicName: 'Límite de una función' } })

describe('paraReponer (L31-d)', () => {
  it('una respuesta corta no entra por reposición: solo por el armado, que la revisa', () => {
    const filas = paraReponer(ctx, [emitida('short_answer'), emitida('multiple_choice'), emitida('matching')], true, 'm')
    expect(filas.map((f) => f.pregunta.type)).toEqual(['multiple_choice', 'matching'])
  })

  it('el resto de los tipos entra como antes', () => {
    const filas = paraReponer(ctx, [emitida('true_false'), emitida('numeric')], true, 'm')
    expect(filas.map((f) => [f.pregunta.type, f.temaNombre])).toEqual([['true_false', 'Límite de una función'], ['numeric', 'Límite de una función']])
  })

  it('por pase tampoco entra una corta', () => {
    expect(paraReponer({ ...ctx, origen: 'pase' }, [emitida('short_answer')], true, 'm')).toEqual([])
  })
})
