import { describe, expect, it } from 'vitest'
import { NIVEL_OPTIONS } from './nivel-options'

describe('nivel-options', () => {
  it('los tres niveles, en orden, cada uno con rótulo, detalle e ícono', () => {
    expect(NIVEL_OPTIONS.map((o) => o.value)).toEqual(['Primario', 'Secundario', 'Superior'])
    for (const o of NIVEL_OPTIONS) {
      expect(o.label).toMatch(/^Nivel /)
      expect(o.sub.length).toBeGreaterThan(0)
      expect(o.Icon).toBeTruthy()
    }
  })
})
