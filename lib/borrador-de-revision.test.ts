import { describe, expect, it } from 'vitest'
import { aplicarCambios, cambiosDe, sonCambios } from './borrador-de-revision'
import type { Question } from '@/lib/types'

const p = (id: string, question: string) => ({ id, type: 'multiple_choice', topic: 't', topicName: 'T', question, options: ['a', 'b'], correctAnswer: 0, explanation: '' }) as Question

describe('EQD5.1 (4) · el borrador de «Revisá y aprobá»', () => {
  const guardado = [p('q1', 'Una'), p('q2', 'Dos')]

  it('guarda solo lo que cambió, con cómo estaba cuando se escribió', () => {
    expect(cambiosDe(guardado, guardado)).toEqual([])
    const cambios = cambiosDe(guardado, [p('q1', 'Una'), p('q2', 'Dos corregida')])
    expect(cambios.map((c) => c.pregunta.id)).toEqual(['q2'])
    expect(sonCambios(cambios)).toBe(true)
    expect(sonCambios([{ antes: 1 }])).toBe(false)
  })

  it('se aplica sobre lo que no cambió; lo que ya está igual no cuenta', () => {
    const cambios = cambiosDe(guardado, [p('q1', 'Una mía'), p('q2', 'Dos mía')])
    const r = aplicarCambios(cambios, [p('q1', 'Una'), p('q2', 'Dos mía')])
    expect(r.preguntas.map((q) => q.question)).toEqual(['Una mía', 'Dos mía'])
    expect(r.chocan).toEqual([])
  })

  it('si la pregunta cambió o ya no está, no la pisa: la devuelve aparte', () => {
    const cambios = cambiosDe(guardado, [p('q1', 'Una mía'), p('q2', 'Dos mía')])
    const r = aplicarCambios(cambios, [p('q1', 'Una de otra pestaña')])
    expect(r.preguntas.map((q) => q.question)).toEqual(['Una de otra pestaña'])
    expect(r.chocan.map((c) => c.pregunta.question)).toEqual(['Una mía', 'Dos mía'])
  })
})
