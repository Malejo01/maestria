import { describe, expect, it } from 'vitest'
import { huboTraspasoReal } from './traspaso-invitado'

/** L53 (C653): los resultados de «Me preparo solo» también son progreso recuperado. */
describe('huboTraspasoReal · resultados', () => {
  it('solo resultados movidos: cuenta', () => {
    expect(huboTraspasoReal({ claimed: true, movedAttempts: 0, movedMemberships: 0, movedResults: 1 })).toBe(true)
  })
  it('nada movido: no', () => {
    expect(huboTraspasoReal({ claimed: true, movedAttempts: 0, movedMemberships: 0, movedResults: 0 })).toBe(false)
    expect(huboTraspasoReal({ claimed: false, movedResults: 3 })).toBe(false)
  })
})
