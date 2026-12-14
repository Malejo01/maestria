import { describe, expect, it, vi } from 'vitest'
import { consultarPago, crearPreferencia, esDePrueba } from './mercadopago'

/** BQ2 · El cliente de Mercado Pago con `fetch` inyectado: nunca se llama a la API ni se usan credenciales reales. */
const respuesta = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status })
const PARAMS = { titulo: 'MaestrIA · Plan Particular', monto: 10000, externalReference: '41', urlBase: 'https://maestria.example', emailDelPagador: 'p@x.test' }

describe('crearPreferencia', () => {
  it('pide el monto del servidor en pesos argentinos, con la fila como referencia y el webhook como notificación', async () => {
    const pedir = vi.fn(async () => respuesta({ id: 'pref-1', init_point: 'https://mp/real', sandbox_init_point: 'https://mp/sandbox' }))
    const pref = await crearPreferencia(PARAMS, 'TEST-abc', pedir)
    expect(pref).toEqual({ id: 'pref-1', initPoint: 'https://mp/real', sandboxInitPoint: 'https://mp/sandbox' })
    const [url, init] = pedir.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.mercadopago.com/checkout/preferences')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer TEST-abc')
    const cuerpo = JSON.parse(String(init.body))
    expect(cuerpo.items).toEqual([expect.objectContaining({ unit_price: 10000, quantity: 1, currency_id: 'ARS' })])
    expect(cuerpo.external_reference).toBe('41')
    expect(cuerpo.notification_url).toBe('https://maestria.example/api/pagos/mercadopago')
    expect(cuerpo.auto_return).toBe('approved')
  })

  it('las tres vueltas (aprobado, pendiente, rechazado) vuelven a /precios/gracias con el pago, y el estado de la URL no es lo que manda', async () => {
    const pedir = vi.fn(async () => respuesta({ id: 'p', init_point: 'https://mp/real' }))
    await crearPreferencia(PARAMS, 'TEST-abc', pedir)
    const { back_urls } = JSON.parse(String((pedir.mock.calls[0] as unknown as [string, RequestInit])[1].body))
    expect(back_urls.success).toBe('https://maestria.example/precios/gracias?pago=41&estado=aprobado')
    expect(back_urls.pending).toBe('https://maestria.example/precios/gracias?pago=41&estado=pendiente')
    expect(back_urls.failure).toBe('https://maestria.example/precios/gracias?pago=41&estado=rechazado')
  })

  it('sin email del pagador no manda `payer`', async () => {
    const pedir = vi.fn(async () => respuesta({ id: 'p', init_point: 'https://mp/real' }))
    await crearPreferencia({ ...PARAMS, emailDelPagador: null }, 'TEST-abc', pedir)
    expect(JSON.parse(String((pedir.mock.calls[0] as unknown as [string, RequestInit])[1].body))).not.toHaveProperty('payer')
  })

  it('sin link sandbox, `sandboxInitPoint` es null', async () => {
    const pref = await crearPreferencia(PARAMS, 'TEST-abc', async () => respuesta({ id: 'p', init_point: 'https://mp/real' }))
    expect(pref.sandboxInitPoint).toBeNull()
  })

  it.each([401, 400, 500])('si Mercado Pago responde %i, falla con un error claro (sin pasar el cuerpo ni el token)', async (estado) => {
    const error = await crearPreferencia(PARAMS, 'TEST-secreto', async () => respuesta({ message: 'x' }, estado)).catch((e: Error) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain(String(estado))
    expect((error as Error).message).not.toContain('TEST-secreto')
  })

  it('si no devuelve el link de pago, falla', async () => {
    await expect(crearPreferencia(PARAMS, 'TEST-abc', async () => respuesta({ id: 'p' }))).rejects.toThrow(/link de pago/)
    await expect(crearPreferencia(PARAMS, 'TEST-abc', async () => respuesta({ init_point: 'https://mp/real' }))).rejects.toThrow(/link de pago/)
  })
})

describe('consultarPago', () => {
  it('lee id, estado, referencia, monto y moneda; con el token en la cabecera', async () => {
    const pedir = vi.fn(async () => respuesta({ id: 9001, status: 'approved', external_reference: '41', transaction_amount: 10000, currency_id: 'ARS' }))
    expect(await consultarPago('9001', 'TEST-abc', pedir)).toEqual({ id: '9001', status: 'approved', externalReference: '41', monto: 10000, moneda: 'ARS' })
    const [url, init] = pedir.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.mercadopago.com/v1/payments/9001')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer TEST-abc')
  })

  it('el id va codificado en la URL (no se puede colar otra ruta)', async () => {
    const pedir = vi.fn(async () => respuesta({}))
    await consultarPago('../preferences?x=1', 'TEST-abc', pedir)
    expect((pedir.mock.calls[0] as unknown as [string])[0]).toBe('https://api.mercadopago.com/v1/payments/..%2Fpreferences%3Fx%3D1')
  })

  it('sin estado, referencia o monto de tipo válido: estado vacío (→ pendiente), referencia y monto null', async () => {
    expect(await consultarPago('7', 'TEST-abc', async () => respuesta({ external_reference: 41, transaction_amount: '10000' }))).toEqual({
      id: '7',
      status: '',
      externalReference: null,
      monto: null,
      moneda: null,
    })
  })

  it('un pago que no existe (404) falla', async () => {
    await expect(consultarPago('1', 'TEST-abc', async () => respuesta({}, 404))).rejects.toThrow(/404/)
  })
})

describe('esDePrueba', () => {
  it('solo las credenciales que empiezan con TEST- usan el link sandbox', () => {
    expect(esDePrueba('TEST-123')).toBe(true)
    expect(esDePrueba('APP_USR-123')).toBe(false)
    expect(esDePrueba('')).toBe(false)
  })
})
