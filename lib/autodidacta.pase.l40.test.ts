import { describe, expect, it } from 'vitest'
import { seOfreceElPase, type Acceso } from './autodidacta'

/** L40-a (H1, H2) · Cuándo se ofrece el pase de la materia. 15/12/2026, hora de Argentina. */
const conCupo: Acceso = { pase: null, quedan: { diagnostico: 1, practica: 2, simulacro: 0 } }
const sinCupo: Acceso = { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 } }
const conPase: Acceso = { pase: '2026-12-22', quedan: { diagnostico: null, practica: null, simulacro: null } }
const fechaExamen = '2026-12-15'
const diaAnterior = new Date('2026-12-14T15:00:00Z')
const diaDelExamen = new Date('2026-12-15T15:00:00Z')
const diaDespues = new Date('2026-12-16T15:00:00Z')

describe.each([
  ['con cupo', conCupo],
  ['sin cupo', sinCupo],
])('L40-a · seOfreceElPase %s', (_caso, acceso) => {
  it.each([
    ['el día anterior', diaAnterior, true],
    ['el día del examen', diaDelExamen, true],
    ['a las 23:59 AR del día del examen', new Date('2026-12-16T02:59:00Z'), true],
    ['a las 00:00 AR del día siguiente', new Date('2026-12-16T03:00:00Z'), false],
    ['el día después', diaDespues, false],
  ])('%s', (_momento, hoy, esperado) => {
    expect(seOfreceElPase({ acceso, fechaExamen, hoy })).toBe(esperado)
  })

  it('sin fecha de examen se ofrece', () => {
    expect(seOfreceElPase({ acceso, fechaExamen: null, hoy: diaDespues })).toBe(true)
  })
})

describe('L40-a · con el pase vigente', () => {
  it.each([diaAnterior, diaDelExamen, diaDespues])('no se ofrece (%s)', (hoy) => {
    expect(seOfreceElPase({ acceso: conPase, fechaExamen, hoy })).toBe(false)
  })
})
