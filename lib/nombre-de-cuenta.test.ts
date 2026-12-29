import { describe, expect, it } from 'vitest'
import { leerNombreDeCuenta } from './nombre-de-cuenta'

describe('EQE2.2 · el nombre de la cuenta', () => {
  it('recorta y junta los espacios', () => {
    expect(leerNombreDeCuenta('  Ana    Pérez  ')).toEqual({ ok: true, nombre: 'Ana Pérez' })
  })
  it.each([[''], ['   '], ['A'], ['x'.repeat(81)], ['Ana\nPérez'], ['Ana\u0000'], [7], [undefined]])('rechaza %j', (valor) => {
    expect(leerNombreDeCuenta(valor).ok).toBe(false)
  })
  it('acepta los bordes: 2 y 80', () => {
    expect(leerNombreDeCuenta('Al').ok).toBe(true)
    expect(leerNombreDeCuenta('x'.repeat(80)).ok).toBe(true)
  })
})
