/** L63 · «Se vende un pase»: la misma regla para las rutas y la página. Precios ficticios. */
import { describe, expect, it } from 'vitest'
import { hayPaseALaVenta } from './autodidacta'
import { seVendeElPase } from './pagos'

const COBRA = { MAESTRIA_WHATSAPP_CONTACTO: '5491100000000' }
const OFERTA = [{ alcance: 'mesa_materia' }]

describe('hayPaseALaVenta', () => {
  it('con precio o con una oferta del instituto', () => {
    expect(hayPaseALaVenta(6000)).toBe(true)
    expect(hayPaseALaVenta(null, OFERTA)).toBe(true)
    expect(hayPaseALaVenta(null, [])).toBe(false)
    expect(hayPaseALaVenta(null)).toBe(false)
  })
})

describe('seVendeElPase', () => {
  it('las ofertas del instituto cuentan aunque no haya precio del pase de siempre', () => {
    expect(seVendeElPase(OFERTA, COBRA)).toBe(true)
    expect(seVendeElPase([], COBRA)).toBe(false)
    expect(seVendeElPase([], { ...COBRA, MAESTRIA_PRECIO_PASE_ALUMNO: '6000' })).toBe(true)
  })
  it('sin ninguna forma de pagar no se vende nada', () => {
    expect(seVendeElPase(OFERTA, {})).toBe(false)
  })
})
