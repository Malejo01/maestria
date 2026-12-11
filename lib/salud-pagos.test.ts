import { beforeEach, describe, expect, it, vi } from 'vitest'

/** BQ2b · /admin/salud muestra el motivo de cada pago para revisar, también los nuevos (moneda y monto que Mercado Pago no informó). */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/respaldo-server', () => ({ estadoDelRespaldo: vi.fn() }))

import { pagosARevisar } from './salud-server'
import { alertasDelSistema } from './salud'
import { SALUD } from './textos'

const fila = (id: number, revisar: string | null) => ({ id, monto: 10000, revisar, actualizado_el: '2026-12-10T10:00:00.000Z', docente: 'Silvana' })

beforeEach(() => vi.clearAllMocks())

describe('pagosARevisar · los motivos', () => {
  it('cada motivo que escribe el webhook llega con su nombre, y lo que no se conoce es «pendiente en Mercado Pago»', async () => {
    sqlMock.mockResolvedValue([fila(1, 'montoDistinto'), fila(2, 'monedaDistinta'), fila(3, 'montoDesconocido'), fila(4, null), fila(5, 'algoNuevo'), fila(6, 'falloAlAcreditar')])
    const pagos = await pagosARevisar()
    expect(pagos?.map((p) => p.motivo)).toEqual(['montoDistinto', 'monedaDistinta', 'montoDesconocido', 'pendienteEnMercadoPago', 'pendienteEnMercadoPago', 'falloAlAcreditar'])
  })

  it('todos los motivos tienen su texto en español y la alerta del admin lo lleva', async () => {
    for (const motivo of ['montoDistinto', 'monedaDistinta', 'montoDesconocido', 'falloAlAcreditar', 'pendienteEnMercadoPago'] as const) {
      expect(SALUD.pagos.motivo[motivo]).toMatch(/\S/)
    }
    const alertas = alertasDelSistema({
      ultimaHora: { total: 0, fallidas: 0, crudas: null, descartadas: null },
      pagos: [{ id: 2, docente: 'Silvana', monto: 10000, motivo: 'monedaDistinta', desde: '2026-12-10T10:00:00.000Z' }],
      ahora: new Date('2026-12-10T12:00:00Z'),
    })
    expect(alertas).toEqual([expect.objectContaining({ clave: 'alerta-pago|2', motivo: 'monedaDistinta' })])
  })
})
