import { describe, expect, it } from 'vitest'
import { nivelDeAcierto } from './nivel-de-acierto'

describe('nivelDeAcierto (AU1)', () => {
  it('cortes en 60 % y 80 %, como la ficha del grupo', () => {
    expect(nivelDeAcierto(1, 4)).toBe('flojo')
    expect(nivelDeAcierto(2, 4)).toBe('flojo')
    expect(nivelDeAcierto(3, 5)).toBe('regular')
    expect(nivelDeAcierto(3, 4)).toBe('regular')
    expect(nivelDeAcierto(4, 5)).toBe('bien')
    expect(nivelDeAcierto(0, 0)).toBe('flojo')
  })
})
