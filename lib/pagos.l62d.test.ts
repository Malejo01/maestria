/** ux77 · Una sola regla de «se puede pagar». */
import { describe, expect, it } from 'vitest'
import { sePuedePagar } from '@/lib/pagos'

const particular = { plan: 'particular', forma: 'mensual', cantidad: 1 } as const
const pase = { plan: 'pase_alumno', forma: 'pase', cantidad: 1 } as const
const aula = { plan: 'aula', forma: 'mensual', cantidad: 1 } as const

describe('sePuedePagar', () => {
  it('sin nada, no', () => {
    for (const p of [particular, pase, aula]) expect(sePuedePagar(p, {})).toBe(false)
  })
  it('con checkout o WhatsApp, todos', () => {
    for (const env of [{ MERCADOPAGO_ACCESS_TOKEN: 'x' }, { MAESTRIA_WHATSAPP_CONTACTO: '+54 9 11 2345 6789' }]) {
      for (const p of [particular, pase, aula]) expect(sePuedePagar(p, env)).toBe(true)
    }
  })
  it('el link fijo solo sirve para el particular de ese nivel y esa forma', () => {
    const env = { MAESTRIA_LINK_MENSUAL_1: 'https://mpago.la/x' }
    expect(sePuedePagar(particular, env)).toBe(true)
    expect(sePuedePagar({ ...particular, forma: 'pase' }, env)).toBe(false)
    expect(sePuedePagar(pase, env)).toBe(false)
    expect(sePuedePagar(aula, env)).toBe(false)
  })
  it('un WhatsApp que no es un número no cuenta', () => {
    expect(sePuedePagar(pase, { MAESTRIA_WHATSAPP_CONTACTO: 'escribinos' })).toBe(false)
  })
})
