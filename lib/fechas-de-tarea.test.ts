import { describe, expect, it } from 'vitest'
import { atajosDeFecha, diasHastaElViernes } from '@/lib/fechas-de-tarea'

const valores = (ahora: string) => Object.fromEntries(atajosDeFecha(new Date(ahora)).map((a) => [a.clave, a.valor]))

describe('CE4 · atajos de fecha sobre el día argentino', () => {
  it('un lunes: hoy, +3, el viernes de esa semana y +7, siempre a las 23:59', () => {
    // 2026-12-14 es lunes
    expect(valores('2026-12-14T15:00:00Z')).toEqual({
      hoy: '2026-12-14T23:59',
      en3dias: '2026-12-17T23:59',
      viernes: '2026-12-18T23:59',
      enUnaSemana: '2026-12-21T23:59',
    })
  })

  it('un viernes, «El viernes» es el de la semana que viene (hoy ya tiene su atajo)', () => {
    expect(valores('2026-12-18T15:00:00Z').viernes).toBe('2026-12-25T23:59')
    expect(valores('2026-12-18T15:00:00Z').hoy).toBe('2026-12-18T23:59')
    expect(diasHastaElViernes(5)).toBe(7)
  })

  it('un sábado y un domingo, el viernes que viene', () => {
    expect(valores('2026-12-19T15:00:00Z').viernes).toBe('2026-12-25T23:59')
    expect(valores('2026-12-20T15:00:00Z').viernes).toBe('2026-12-25T23:59')
  })

  it('cruza el mes y el año', () => {
    expect(valores('2026-12-30T15:00:00Z')).toMatchObject({ en3dias: '2027-01-02T23:59', enUnaSemana: '2027-01-06T23:59', viernes: '2027-01-01T23:59' })
  })

  it('usa el día de Argentina: a las 01:00 UTC del sábado todavía es viernes allá', () => {
    // 2026-12-19T01:00Z = viernes 18/12 22:00 en Buenos Aires
    expect(valores('2026-12-19T01:00:00Z').hoy).toBe('2026-12-18T23:59')
    expect(valores('2026-12-19T01:00:00Z').viernes).toBe('2026-12-25T23:59')
  })
})

describe('CE7b · la fecha que dice cada atajo', () => {
  it('«25/12» para el viernes del 25', async () => {
    const { fechaDeAtajo } = await import('@/lib/fechas-de-tarea')
    expect(fechaDeAtajo('2026-12-25T23:59')).toBe('25/12')
    expect(fechaDeAtajo('2027-01-02T23:59')).toBe('02/01')
  })
})
