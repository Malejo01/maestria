import { describe, expect, it } from 'vitest'
import { bloqueosDeBaja } from './baja-de-cuenta'

const nada = { esAdmin: false, pagos: 0, pagosPendientes: 0, pagosSeConservan: false, unicaCoordinacion: false }

describe('EQE2.2 · qué frena el borrado', () => {
  it('sin nada de eso, se puede', () => expect(bloqueosDeBaja(nada)).toEqual([]))

  it('`pago_pendiente` frena siempre, también cuando los pagos ya se conservan', () => {
    expect(bloqueosDeBaja({ ...nada, pagos: 1, pagosPendientes: 1, pagosSeConservan: true })).toEqual(['pago_pendiente'])
    expect(bloqueosDeBaja({ ...nada, pagos: 1, pagosPendientes: 1 })).toEqual(['pago_pendiente', 'tiene_pagos'])
  })

  it('`tiene_pagos` frena solo mientras los pagos no se puedan conservar', () => {
    expect(bloqueosDeBaja({ ...nada, pagos: 2 })).toEqual(['tiene_pagos'])
    expect(bloqueosDeBaja({ ...nada, pagos: 2, pagosSeConservan: true })).toEqual([])
  })

  it('la única coordinación y la cuenta de administración', () => {
    expect(bloqueosDeBaja({ ...nada, unicaCoordinacion: true })).toEqual(['unica_coordinacion'])
    expect(bloqueosDeBaja({ ...nada, esAdmin: true })).toEqual(['admin'])
  })
})
