import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L62-2 · El cupón en efectivo sin pagar no es un pago «en revisión»: se guarda el `status_detail` y se lee. */
const { sql, consultarPago } = vi.hoisted(() => ({ sql: vi.fn(), consultarPago: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql }))
vi.mock('@/lib/mercadopago', async (original) => ({ ...(await original<object>()), consultarPago }))

import { leerPago, procesarNotificacion } from './pagos-server'

const llega = (status: string, detalleDelEstado?: string) =>
  consultarPago.mockResolvedValue({ id: '9001', status, externalReference: '41', monto: 1000, moneda: 'ARS', ...(detalleDelEstado ? { detalleDelEstado } : {}) })
const escrito = () => sql.mock.calls.map((c) => ({ texto: (c[0] as string[]).join('?'), valores: c.slice(1) })).find((q) => q.texto.includes("- 'statusDetail'"))!
const fila = (extra: Record<string, unknown> = {}) => ({ id: 41, estado: 'pendiente', monto: 1000, detalle: {}, acreditado_el: null, plan: 'particular', forma: 'pase', cantidad: 2, creado_el: new Date().toISOString(), ...extra })

beforeEach(() => {
  sql.mockReset().mockResolvedValue([])
  consultarPago.mockReset()
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-x')
})

describe('L62-2 · el aviso de Mercado Pago', () => {
  it('pendiente: guarda el status_detail en el detalle de la fila', async () => {
    llega('pending', 'pending_waiting_payment')
    expect(await procesarNotificacion('9001')).toBe('pendiente')
    expect(escrito().valores).toContain(JSON.stringify({ statusDetail: 'pending_waiting_payment' }))
  })

  it('sin status_detail, saca el viejo y no guarda nada', async () => {
    llega('in_process')
    await procesarNotificacion('9001')
    expect(escrito().valores).toContain('{}')
  })

  it('consultarPago lo lee de la respuesta', async () => {
    const real = await vi.importActual<typeof import('@/lib/mercadopago')>('@/lib/mercadopago')
    const pago = await real.consultarPago('1', 'TEST-x', async () => new Response(JSON.stringify({ status: 'pending', status_detail: 'pending_waiting_payment' })))
    expect(pago.detalleDelEstado).toBe('pending_waiting_payment')
  })
})

describe('L62-2 · leerPago', () => {
  it('cupón sin pagar', async () => {
    sql.mockResolvedValue([fila({ detalle: { statusDetail: 'pending_waiting_payment' } })])
    expect((await leerPago('u', 41))?.faltaPagarElCupon).toBe(true)
  })

  it.each([
    ['en revisión de Mercado Pago', { detalle: { statusDetail: 'pending_review_manual' } }],
    ['sin dato', {}],
    ['marcado para revisar', { detalle: { statusDetail: 'pending_waiting_payment', revisar: 'montoDistinto' } }],
    ['ya aprobado', { estado: 'aprobado', detalle: { statusDetail: 'pending_waiting_payment' } }],
  ])('%s: no', async (_, extra) => {
    sql.mockResolvedValue([fila(extra)])
    expect((await leerPago('u', 41))?.faltaPagarElCupon).toBeFalsy()
  })
})
