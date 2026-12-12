import { describe, expect, it } from 'vitest'
import { avisoDeLaCuenta } from './avisos-de-la-cuenta'

describe('avisoDeLaCuenta (LS171)', () => {
  it('nunca hay dos avisos: apagados y sin verificar se juntan en uno', () => {
    expect(avisoDeLaCuenta({ conMigracion: true, enviando: false, verificado: false })).toBe('apagados-y-sin-verificar')
  })
  it('cada caso solo', () => {
    expect(avisoDeLaCuenta({ conMigracion: false, enviando: false, verificado: false })).toBe('no-disponible')
    expect(avisoDeLaCuenta({ conMigracion: true, enviando: false, verificado: true })).toBe('apagados')
    expect(avisoDeLaCuenta({ conMigracion: true, enviando: true, verificado: false })).toBe('sin-verificar')
    expect(avisoDeLaCuenta({ conMigracion: true, enviando: true, verificado: true })).toBeNull()
  })
})
