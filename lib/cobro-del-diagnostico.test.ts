import { describe, expect, it } from 'vitest'
import { VIGENCIA_DEL_COBRO_MS, cobroVigente, contenidoDelCobro, esCobroConForma } from './cobro-del-diagnostico'

const AHORA = Date.UTC(2026, 11, 21, 12, 0, 0)

describe('CQ1 · el cobro del diagnóstico (puro)', () => {
  it('el contenido ata tipo, usuario, materia y hora, y es canónico', () => {
    expect(contenidoDelCobro('u1', 7, 123)).toBe('{"tipo":"diagnostico","userId":"u1","programId":7,"emitidoEn":123}')
    expect(contenidoDelCobro('u2', 7, 123)).not.toBe(contenidoDelCobro('u1', 7, 123))
    expect(contenidoDelCobro('u1', 8, 123)).not.toBe(contenidoDelCobro('u1', 7, 123))
    expect(contenidoDelCobro('u1', 7, 124)).not.toBe(contenidoDelCobro('u1', 7, 123))
  })

  it('no lleva datos del alumno más allá de su id', () => {
    expect(Object.keys(JSON.parse(contenidoDelCobro('u1', 7, 1)))).toEqual(['tipo', 'userId', 'programId', 'emitidoEn'])
  })

  it('la vigencia es de 8 días', () => {
    expect(VIGENCIA_DEL_COBRO_MS).toBe(8 * 24 * 60 * 60 * 1000)
    expect(cobroVigente(AHORA - 7 * 24 * 3600_000, AHORA)).toBe(true)
    expect(cobroVigente(AHORA - VIGENCIA_DEL_COBRO_MS + 60_000, AHORA)).toBe(true)
    expect(cobroVigente(AHORA - VIGENCIA_DEL_COBRO_MS - 1, AHORA)).toBe(false)
  })

  it('no acepta fechas del futuro (más de 1 min) ni valores raros', () => {
    expect(cobroVigente(AHORA + 30_000, AHORA)).toBe(true)
    expect(cobroVigente(AHORA + 61_000, AHORA)).toBe(false)
    expect(cobroVigente(Number.NaN, AHORA)).toBe(false)
    expect(cobroVigente('123', AHORA)).toBe(false)
    expect(cobroVigente(null, AHORA)).toBe(false)
  })

  it('la forma: emitidoEn entero y firma de texto', () => {
    expect(esCobroConForma({ emitidoEn: 1, firma: 'abc' })).toBe(true)
    expect(esCobroConForma({ emitidoEn: 1.5, firma: 'abc' })).toBe(false)
    expect(esCobroConForma({ emitidoEn: 1, firma: '' })).toBe(false)
    expect(esCobroConForma({ emitidoEn: '1', firma: 'abc' })).toBe(false)
    expect(esCobroConForma(null)).toBe(false)
  })
})
