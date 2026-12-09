import { describe, expect, it } from 'vitest'
import { idPositivoDeRuta } from './id-valido'

describe('idPositivoDeRuta', () => {
  it('acepta enteros positivos', () => {
    expect(idPositivoDeRuta('7')).toBe(7)
    expect(idPositivoDeRuta('1204')).toBe(1204)
  })
  it('rechaza lo que no es un entero positivo', () => {
    for (const v of ['abc', '', '0', '-3', '1.5', '1e3', ' 4', '12abc', '9'.repeat(20)]) expect(idPositivoDeRuta(v)).toBeNull()
  })
})
