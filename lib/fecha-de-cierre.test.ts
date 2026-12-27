import { describe, expect, it } from 'vitest'
import { cierreYaPasado } from './fecha-de-cierre'

const ahora = new Date('2026-12-26T15:00:00Z')
const hace = (minutos: number) => new Date(ahora.getTime() - minutos * 60_000)

describe('EQC12.1 · cierreYaPasado', () => {
  it('una fecha nueva que ya pasó no vale; una de ahora en adelante, sí', () => {
    expect(cierreYaPasado(hace(60 * 24), null, ahora)).toBe(true)
    expect(cierreYaPasado(hace(30), hace(-60), ahora)).toBe(true)
    expect(cierreYaPasado(hace(-1), null, ahora)).toBe(false)
  })
  it('la que ya tenía la tarea puede volver (con o sin segundos), y sin fecha no hay nada que frenar', () => {
    const vieja = new Date('2026-12-20T02:59:45Z')
    expect(cierreYaPasado(vieja, vieja.toISOString(), ahora)).toBe(false)
    expect(cierreYaPasado(new Date('2026-12-20T02:59:00Z'), vieja, ahora)).toBe(false)
    expect(cierreYaPasado(null, vieja, ahora)).toBe(false)
  })
  it('«ahora» con un reloj unos minutos atrasado no es una fecha vieja', () => {
    expect(cierreYaPasado(hace(3), null, ahora)).toBe(false)
  })
})
