import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C628b · La lectura del pago arma el link para volver a armar el mismo pedido. */
const { sql } = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql }))

import { leerPago } from './pagos-server'

const fila = (extra: Record<string, unknown> = {}) => ({ id: 41, estado: 'rechazado', monto: 1000, detalle: {}, acreditado_el: null, plan: 'particular', forma: 'pase', cantidad: 2, creado_el: new Date().toISOString(), ...extra })

beforeEach(() => sql.mockReset())

describe('L52 · leerPago.reintento', () => {
  it('particular: mismo plan, forma y cantidad', async () => {
    sql.mockResolvedValue([fila()])
    expect((await leerPago('u', 41))?.reintento).toBe('/precios/pagar?plan=particular&forma=pase&cantidad=2')
  })

  it('pase de alumno: lleva materia y alcance', async () => {
    sql.mockResolvedValue([fila({ plan: 'pase_alumno', cantidad: 1, detalle: { materia: 7, alcance: 'mesa_materia' } })])
    const url = (await leerPago('u', 41))?.reintento ?? ''
    expect(url).toContain('plan=pase_alumno&forma=pase&cantidad=1&materia=7&alcance=mesa_materia')
  })

  it('aprobado, o un pedido que ya no se puede armar: sin link', async () => {
    sql.mockResolvedValue([fila({ estado: 'aprobado' })])
    expect((await leerPago('u', 41))?.reintento).toBeUndefined()
    sql.mockResolvedValue([fila({ plan: 'pase_alumno', cantidad: 1 })])
    expect((await leerPago('u', 41))?.reintento).toBeUndefined()
  })
})
