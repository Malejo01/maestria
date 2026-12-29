import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L40-b (H3) · La preferencia de Mercado Pago vence a los 7 días y el pago pendiente viejo se muestra como vencido. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/respaldo-server', () => ({ estadoDelRespaldo: vi.fn() }))

import { crearPreferencia } from './mercadopago'
import { pagoVencido } from './pagos'
import { leerPago, pagosRecientes } from './pagos-server'
import { pagosARevisar } from './salud-server'

const DIA = 24 * 60 * 60 * 1000
const AHORA = new Date('2026-12-28T13:00:00.000Z')
const hace = (ms: number) => new Date(AHORA.getTime() - ms).toISOString()
const VIEJO = hace(7 * DIA + 60_000)
const NUEVO = hace(6 * DIA + 23 * 60 * 60 * 1000)

beforeEach(() => vi.clearAllMocks())

describe('crearPreferencia · vence a los 7 días', () => {
  it('manda las cuatro claves con la hora argentina y el reloj inyectado', async () => {
    const pedir = vi.fn(async () => new Response(JSON.stringify({ id: 'p', init_point: 'https://mp/real' })))
    await crearPreferencia({ titulo: 't', monto: 1, externalReference: '41', urlBase: 'https://m.example' }, 'TEST-abc', pedir, AHORA)
    const cuerpo = JSON.parse(String((pedir.mock.calls[0] as unknown as [string, RequestInit])[1].body))
    expect(cuerpo).toMatchObject({
      expires: true,
      expiration_date_from: '2026-12-28T10:00:00.000-03:00',
      expiration_date_to: '2027-01-04T10:00:00.000-03:00',
      date_of_expiration: '2027-01-04T10:00:00.000-03:00',
    })
  })
})

describe('pagoVencido', () => {
  it('a los 7 días y un minuto sí; a los 6 días y 23 horas no', () => {
    expect(pagoVencido({ estado: 'pendiente', creadoEl: VIEJO }, AHORA)).toBe(true)
    expect(pagoVencido({ estado: 'pendiente', creadoEl: NUEVO }, AHORA)).toBe(false)
  })

  it('solo los pendientes: un aprobado, rechazado o cancelado viejo no vence', () => {
    for (const estado of ['aprobado', 'rechazado', 'cancelado']) expect(pagoVencido({ estado, creadoEl: VIEJO }, AHORA)).toBe(false)
  })

  it('un pendiente marcado para revisar ya se cobró: no vence; sin fecha tampoco', () => {
    expect(pagoVencido({ estado: 'pendiente', creadoEl: VIEJO, revisar: 'falloAlAcreditar' }, AHORA)).toBe(false)
    expect(pagoVencido({ estado: 'pendiente', creadoEl: undefined }, AHORA)).toBe(false)
  })
})

describe('las lecturas lo marcan sin escribir', () => {
  const fila = (creado_el: string, detalle: Record<string, unknown> = {}) => ({ id: 1, estado: 'pendiente', monto: 100, detalle, acreditado_el: null, creado_el, plan: 'particular', docente: 'Docente de prueba', codigo: null })
  const soloLecturas = () => {
    for (const [partes] of sqlMock.mock.calls) expect((partes as string[]).join('?').trim()).toMatch(/^SELECT/)
  }

  it('leerPago (/precios/gracias)', async () => {
    sqlMock.mockResolvedValueOnce([fila(VIEJO)]).mockResolvedValueOnce([fila(NUEVO)])
    expect((await leerPago('u', 1, AHORA))?.vencido).toBe(true)
    expect((await leerPago('u', 1, AHORA))?.vencido).toBe(false)
    soloLecturas()
  })

  it('pagosRecientes (/admin/planes)', async () => {
    sqlMock.mockResolvedValue([fila(VIEJO), fila(NUEVO), fila(VIEJO, { revisar: 'montoDistinto' })])
    expect((await pagosRecientes(10, AHORA)).map((p) => p.vencido)).toEqual([true, false, false])
    soloLecturas()
  })

  it('pagosARevisar (/admin/salud): el que solo está pendiente en Mercado Pago pasa a «vencido»', async () => {
    const f = (creado_el: string, revisar: string | null) => ({ id: 1, monto: 100, revisar, creado_el, actualizado_el: creado_el, docente: 'Docente de prueba' })
    sqlMock.mockResolvedValue([f(VIEJO, null), f(NUEVO, null), f(VIEJO, 'falloAlAcreditar')])
    expect((await pagosARevisar(AHORA))?.map((p) => p.motivo)).toEqual(['vencido', 'pendienteEnMercadoPago', 'falloAlAcreditar'])
    soloLecturas()
  })
})
