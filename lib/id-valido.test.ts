import { describe, expect, it } from 'vitest'
import { esIdDeLaBase, ID_MAXIMO_DE_LA_BASE, idPositivoDeRuta } from './id-valido'

describe('idPositivoDeRuta', () => {
  it('acepta enteros positivos', () => {
    expect(idPositivoDeRuta('7')).toBe(7)
    expect(idPositivoDeRuta('1204')).toBe(1204)
  })
  it('rechaza lo que no es un entero positivo', () => {
    for (const v of ['abc', '', '0', '-3', '1.5', '1e3', ' 4', '12abc', '9'.repeat(20)]) expect(idPositivoDeRuta(v)).toBeNull()
  })
})

describe('esIdDeLaBase (LS298)', () => {
  it('acepta de 1 hasta el máximo de un int4', () => {
    expect(esIdDeLaBase(1)).toBe(true)
    expect(esIdDeLaBase(ID_MAXIMO_DE_LA_BASE)).toBe(true)
  })
  it('rechaza lo que Postgres no puede tener como id', () => {
    for (const v of [0, -1, 1.5, ID_MAXIMO_DE_LA_BASE + 1, 99_999_999_999, Number.NaN, Infinity, '5', null, undefined, true]) expect(esIdDeLaBase(v)).toBe(false)
  })
  it('idPositivoDeRuta también corta lo que no entra en un int4', () => {
    expect(idPositivoDeRuta(String(ID_MAXIMO_DE_LA_BASE))).toBe(ID_MAXIMO_DE_LA_BASE)
    expect(idPositivoDeRuta(String(ID_MAXIMO_DE_LA_BASE + 1))).toBeNull()
  })
})
