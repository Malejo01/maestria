import { describe, expect, it } from 'vitest'
import { respuestaSinClave } from './intento-sin-clave'
import { payloadDeRespuesta } from './tipos-moodle'
import type { Answer } from './types'

/** EQD8.3 · Con intentos por delante viajan además las piezas de lo ELEGIDO, para dibujar cada una; la clave, nunca. */
const formula = '$\\frac{3}{4}$'
const respuestas = [
  { type: 'matching', pairs: [{ left: 'Jugo', right: '$500' }, { left: 'Parte', right: formula }], selectedRights: [formula, '$500'] },
  { type: 'gapselect', text: 'Cuesta [[1]] y lleva [[2]]', choices: ['$500', formula, 'SOLO-EN-LA-LISTA'], selectedChoices: [1, 0] },
  { type: 'ddwtos', text: 'Van [[1]] y [[2]]', choices: ['$500', formula], selectedChoices: [1, null] },
  { type: 'ordering', items: ['$500', formula], selectedOrder: [1, 0] },
] as unknown as Answer[]

describe('partesElegidas', () => {
  it.each(respuestas.map((a) => [a.type, a] as const))('%s: juntas son el `selectedText`, y no viaja nada de la clave', (tipo, a) => {
    const guardado = payloadDeRespuesta(a)!
    const p = respuestaSinClave({ question_type: tipo, answer_payload: guardado }).answer_payload as Record<string, unknown>
    const partes = p.partesElegidas as string[]
    expect(partes.join('')).toBe(guardado.selectedText)
    expect(partes.length).toBeGreaterThan(1)
    for (const campo of ['pairs', 'choices', 'items', 'options', 'text', 'correctAnswers', 'acceptedAnswers']) expect(p).not.toHaveProperty(campo)
    expect(JSON.stringify(p)).not.toContain('SOLO-EN-LA-LISTA')
  })

  it('si no dan exactamente lo que ya viaja, no van', () => {
    const guardado = { ...payloadDeRespuesta(respuestas[0])!, selectedText: 'otra cosa' }
    expect(respuestaSinClave({ question_type: 'matching', answer_payload: guardado }).answer_payload).not.toHaveProperty('partesElegidas')
  })

  it('con filas rotas o de otros tipos, tampoco', () => {
    for (const [question_type, answer_payload] of [['matching', { selectedText: 'x' }], ['short_answer', { selectedText: 'x' }]] as const)
      expect(respuestaSinClave({ question_type, answer_payload }).answer_payload).toEqual({ selectedText: 'x' })
  })
})
