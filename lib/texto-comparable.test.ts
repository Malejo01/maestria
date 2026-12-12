import { describe, expect, it } from 'vitest'
import { sinTildesYEspacios, sinTildesEnMinuscula } from './texto-comparable'

describe('texto comparable (LS335)', () => {
  it('sinTildesEnMinuscula: quita tildes y pasa a minúscula, sin tocar los espacios', () => {
    expect(sinTildesEnMinuscula('  Árbol   ÑANDÚ ')).toBe('  arbol   nandu ')
    expect(sinTildesEnMinuscula('')).toBe('')
  })
  it('sinTildesYEspacios: además junta los espacios y recorta', () => {
    expect(sinTildesYEspacios('  Árbol \n\t ÑANDÚ ')).toBe('arbol nandu')
    expect(sinTildesYEspacios('Pérez')).toBe(sinTildesYEspacios('perez'))
    expect(sinTildesYEspacios('   ')).toBe('')
  })
})
