import { describe, expect, it } from 'vitest'
import { algunNombreCoincide, mismoNombre, parDelTraspaso } from './mismo-nombre'

describe('mismoNombre (CZ1)', () => {
  it.each([
    ['Ana', 'Ana Pérez'],
    ['ana', 'ANA PÉREZ'],
    ['Jose', 'José Gómez'],
    ['María José', 'María José Gómez'],
    ['Ana P', 'Ana Pérez'],
    ['Pérez', 'Ana Pérez'],
    ['  ana,  pérez. ', 'Ana Pérez'],
  ])('«%s» con «%s»: coinciden', (invitada, cuenta) => {
    expect(mismoNombre(invitada, cuenta)).toBe(true)
  })

  it.each([
    ['Anita', 'Ana Pérez'],
    ['Bea', 'Ana Pérez'],
    ['Ana', null],
    ['', 'Ana'],
    [null, 'Ana'],
    ['...', 'Ana'],
  ])('«%s» con «%s»: no coinciden', (invitada, cuenta) => {
    expect(mismoNombre(invitada as string | null, cuenta as string | null)).toBe(false)
  })
})

describe('algunNombreCoincide (salto de BS0b2)', () => {
  it('alcanza con que coincida uno de los dos nombres de la invitada', () => {
    expect(algunNombreCoincide({ invitada: 'Bea', vigente: 'Ana', cuenta: 'Ana Pérez' })).toBe(true)
    expect(algunNombreCoincide({ invitada: 'Ana', vigente: 'Bea', cuenta: 'Ana Pérez' })).toBe(true)
    expect(algunNombreCoincide({ invitada: 'Bea', vigente: 'Carla', cuenta: 'Ana Pérez' })).toBe(false)
    expect(algunNombreCoincide({ invitada: 'Bea', vigente: null, cuenta: 'Ana Pérez' })).toBe(false)
  })
})

describe('parDelTraspaso (CZ1)', () => {
  it('es opaco (16 hex), estable, y cambia con la cuenta o con la invitada', () => {
    const par = parDelTraspaso('guest_a', 'cuenta_1')
    expect(par).toMatch(/^[0-9a-f]{16}$/)
    expect(par).not.toContain('guest_a')
    expect(parDelTraspaso('guest_a', 'cuenta_1')).toBe(par)
    expect(parDelTraspaso('guest_a', 'cuenta_2')).not.toBe(par)
    expect(parDelTraspaso('guest_b', 'cuenta_1')).not.toBe(par)
  })
})
