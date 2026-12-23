import { describe, expect, it } from 'vitest'
import { TOPE_DE_MATERIAS, puedeCrearOtraMateria } from './tope-de-materias'

describe('CQ2 · el tope de materias', () => {
  it('son 5', () => {
    expect(TOPE_DE_MATERIAS).toBe(5)
  })
  it('con 0 a 4 se puede crear otra; con 5 o más, no', () => {
    expect([0, 1, 4].map(puedeCrearOtraMateria)).toEqual([true, true, true])
    expect([5, 6, 7, 30].map(puedeCrearOtraMateria)).toEqual([false, false, false, false])
  })
})
