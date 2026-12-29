import { describe, expect, it } from 'vitest'
import { ofertasDelInstituto } from './pases-del-instituto'

/** L48-1 (I1) · Los pases por turno siguen la regla de H1: con el examen ya pasado no se ofrecen. Montos inventados. */
const env = {
  MAESTRIA_PRECIO_PASE_MESA_MATERIA: '1000',
  MAESTRIA_PRECIO_PASE_MESA_TODAS: '2000',
  MAESTRIA_PRECIO_PASE_CUATRIMESTRAL: '3000',
}
const calendario = [
  { tipo: 'mesa', nombre: 'Mesa ficticia', desde: '2026-12-01', hasta: '2027-01-15' },
  { tipo: 'cuatrimestre', nombre: 'Cuatrimestre ficticio', desde: '2027-03-15', hasta: '2027-07-02' },
] as const
/** 29/12 a las 23:30 en Argentina (ya es 30/12 en UTC). */
const HOY = new Date('2026-12-30T02:30:00Z')
const ofertas = (extra: Partial<Parameters<typeof ofertasDelInstituto>[0]> = {}) =>
  ofertasDelInstituto({ env, calendario, hoy: HOY, piloto: false, paseVigente: false, ...extra }).map((o) => o.alcance)
const TODAS = ['mesa_materia', 'mesa_todas', 'cuatrimestral']

describe('L48-1 · el examen de la materia', () => {
  it('rindió ayer: ningún pase', () => {
    expect(ofertas({ fechaExamen: '2026-12-28' })).toEqual([])
  })
  it('el día del examen y antes, se ofrecen', () => {
    expect(ofertas({ fechaExamen: '2026-12-29' })).toEqual(TODAS)
    expect(ofertas({ fechaExamen: '2026-12-30' })).toEqual(TODAS)
  })
  it('sin fecha, como siempre', () => {
    expect(ofertas({ fechaExamen: null })).toEqual(TODAS)
    expect(ofertas()).toEqual(TODAS)
  })
})

describe('L48-1 · el turno del calendario', () => {
  const hasta = (dia: string) => ofertas({ calendario: [{ tipo: 'mesa', nombre: 'Mesa ficticia', desde: '2026-12-01', hasta: dia }] })
  it('terminó ayer: no; termina hoy o mañana: sí', () => {
    expect(hasta('2026-12-28')).toEqual([])
    expect(hasta('2026-12-29')).toEqual(['mesa_materia', 'mesa_todas'])
    expect(hasta('2026-12-30')).toEqual(['mesa_materia', 'mesa_todas'])
  })
})
