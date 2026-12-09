import { describe, expect, it } from 'vitest'
import { huboTraspasoReal } from './traspaso-invitado'

describe('huboTraspasoReal (BD5)', () => {
  it('sin invitado, ya reclamado o sin respuesta usable: no hay cartel', () => {
    expect(huboTraspasoReal(null)).toBe(false)
    expect(huboTraspasoReal({ claimed: false, reason: 'sin_invitado' })).toBe(false)
    expect(huboTraspasoReal({ claimed: false, reason: 'ya_reclamado' })).toBe(false)
    expect(huboTraspasoReal({ error: 'x' })).toBe(false)
  })
  it('invitado vacío (cookie vieja sin nada para pasar): no hay cartel', () => {
    expect(huboTraspasoReal({ claimed: true, movedAttempts: 0, movedMemberships: 0 })).toBe(false)
    expect(huboTraspasoReal({ claimed: true })).toBe(false)
  })
  it('con intentos o grupos pasados de verdad: cartel', () => {
    expect(huboTraspasoReal({ claimed: true, movedAttempts: 3, movedMemberships: 0 })).toBe(true)
    expect(huboTraspasoReal({ claimed: true, movedAttempts: 0, movedMemberships: 1 })).toBe(true)
  })
})
