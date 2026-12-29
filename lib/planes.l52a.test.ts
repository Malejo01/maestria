import { describe, expect, it } from 'vitest'
import { opcionDePago } from './planes'

/** C621 · `checkout` sale del token en el servidor: es un booleano, el token nunca viaja. */
const PRECIOS = { MAESTRIA_PRECIO_MENSUAL_BLOQUE: '1000' }

describe('L52 · opcionDePago y el checkout', () => {
  it('con token marca el checkout, sin exponer el token', () => {
    const opcion = opcionDePago(1, { ...PRECIOS, MERCADOPAGO_ACCESS_TOKEN: 'APP_USR-secreto' })
    expect(opcion.checkout).toBe(true)
    expect(JSON.stringify(opcion)).not.toContain('secreto')
  })

  it('sin token (o vacío) no lo marca', () => {
    expect(opcionDePago(1, PRECIOS).checkout).toBeUndefined()
    expect(opcionDePago(1, { ...PRECIOS, MERCADOPAGO_ACCESS_TOKEN: '  ' }).checkout).toBeUndefined()
  })
})
