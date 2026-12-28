import { describe, expect, it } from 'vitest'
import { mostrarPonerLaFecha, pistaDeLaMesa } from './autodidacta-sin-fecha'

const base = { portal: false, fechaExamen: null, vistaPrevia: false, invitado: false }
const mesa = { tipo: 'mesa' as const, nombre: 'Mesa de febrero', desde: '2027-02-08', hasta: '2027-02-19' }

describe('L13.1-a · mostrarPonerLaFecha', () => {
  it('solo una alumna con cuenta y sin fecha', () => {
    expect(mostrarPonerLaFecha(base)).toBe(true)
    expect(mostrarPonerLaFecha({ ...base, portal: true })).toBe(false)
    expect(mostrarPonerLaFecha({ ...base, vistaPrevia: true })).toBe(false)
    expect(mostrarPonerLaFecha({ ...base, invitado: true })).toBe(false)
    expect(mostrarPonerLaFecha({ ...base, fechaExamen: '2027-02-10' })).toBe(false)
  })
})

describe('L13.1-a · pistaDeLaMesa', () => {
  it('con la mesa que viene o la vigente, nombre y rango', () => {
    const texto = 'Mesa de febrero: del 8 de febrero al 19 de febrero. Elegí el día que rendís esta materia.'
    expect(pistaDeLaMesa(mesa, '2026-12-26')).toBe(texto)
    expect(pistaDeLaMesa(mesa, '2027-02-19')).toBe(texto)
  })
  it('sin turno, con una mesa terminada o con un cuatrimestre no hay pista', () => {
    expect(pistaDeLaMesa(null, '2026-12-26')).toBeNull()
    expect(pistaDeLaMesa(undefined, '2026-12-26')).toBeNull()
    expect(pistaDeLaMesa(mesa, '2027-02-20')).toBeNull()
    expect(pistaDeLaMesa({ ...mesa, tipo: 'cuatrimestre' }, '2026-12-26')).toBeNull()
  })
})
