import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L39-a · Lo que hay que atender: las alertas (C523), «Para atender» (C524), los lotes (C525) y la 049 (C526). */
const m = vi.hoisted(() => ({ sql: vi.fn(), faltan: vi.fn((): string[] => []) }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/respaldo-server', () => ({ estadoDelRespaldo: vi.fn(async () => ({ faltan: [], ultimo: null, cantidad: 0 })) }))
vi.mock('@/lib/respaldo', () => ({ faltaParaRespaldar: m.faltan }))

import { alertasDelSistema, cosasParaAtender } from './salud'
import { alertasActuales, leerParaAtender, leerSalud, lotesSinTerminar } from './salud-server'
import { ADMIN } from './textos'

const T = ADMIN.paraAtender
const consulta = (partes: unknown) => (partes as TemplateStringsArray).join('?')
const nada = { total: 0, fallidas: 0, crudas: null, descartadas: null }

/** Cada consulta contesta según su texto. */
function base(filas: { devolver?: unknown[]; revisar?: unknown[]; pedidos?: number; lotes?: unknown[] } = {}) {
  m.sql.mockImplementation(async (partes: unknown) => {
    const q = consulta(partes)
    if (q.includes("'sin_persona' = 'true'")) return filas.devolver ?? []
    if (q.includes('pedidoDeAlumno')) return [{ n: filas.pedidos ?? 0 }]
    if (q.includes('banco_programa_lotes')) return filas.lotes ?? []
    if (q.includes("detalle ->> 'revisar'")) return filas.revisar ?? []
    if (q.includes('AS hoy')) return [{ hoy: 0, mes: 0 }]
    if (q.includes('GROUP BY endpoint')) return []
    if (q.includes('FROM pagos')) return [{ n: 0 }]
    return [{ total: 0, fallidas: 0, crudas: null, descartadas: null }]
  })
}
const devolver = { id: 41, monto: 10000, mp_payment_id: '9001', creado_el: '2026-12-01T10:00:00.000Z' }

beforeEach(() => {
  vi.clearAllMocks()
  m.faltan.mockReturnValue([])
  base()
})

describe('C523 · los pagos para devolver suman en las alertas', () => {
  it('una alerta por pago, con su fecha', () => {
    const alertas = alertasDelSistema({
      ultimaHora: nada,
      pagos: [],
      paraDevolver: [{ id: 41, docente: 'Cuenta borrada', monto: 10000, mpPaymentId: null, desde: '2026-12-01T10:00:00.000Z' }],
      ahora: new Date('2026-12-28T10:00:00Z'),
    })
    expect(alertas).toEqual([expect.objectContaining({ clave: 'alerta-devolver|41', tipo: 'pago', motivo: 'paraDevolver', fecha: '2026-12-01T10:00:00.000Z' })])
  })

  it('alertasActuales los lee', async () => {
    base({ devolver: [devolver] })
    expect((await alertasActuales()).map((a) => a.clave)).toEqual(['alerta-devolver|41'])
  })
})

describe('C524 · cosasParaAtender', () => {
  const cero = { devolver: 0, revisar: 0, pedidos: 0, lotes: { cuantos: 0, programas: [] }, respaldoSinConfigurar: false }

  it('sin nada, ninguna cosa ni falla', () => {
    expect(cosasParaAtender(cero)).toEqual({ cosas: [], sinRevisar: [] })
  })

  it('un enlace por cada cosa, con su número', () => {
    const r = cosasParaAtender({ devolver: 2, revisar: 1, pedidos: 3, lotes: { cuantos: 2, programas: [{ clave: 'abc', nombre: 'Álgebra' }] }, respaldoSinConfigurar: true })
    expect(r.cosas.map((c) => [c.texto, c.href])).toEqual([
      [T.devolver(2), '/admin/planes#para-devolver'],
      [T.revisar(1), '/admin/salud#salud-pagos'],
      [T.pedidos(3), '/admin/programas'],
      [T.lotes(2), '/admin/programas/abc'],
      [T.respaldo, '/admin/salud#salud-respaldo'],
    ])
  })

  it('lotes de varios programas llevan a la lista; lo que no se pudo leer se nombra', () => {
    const varios = { cuantos: 2, programas: [{ clave: 'a', nombre: 'A' }, { clave: 'b', nombre: 'B' }] }
    expect(cosasParaAtender({ ...cero, lotes: varios }).cosas[0].href).toBe('/admin/programas')
    expect(cosasParaAtender({ ...cero, devolver: null, lotes: null }).sinRevisar).toEqual([T.nombres.devolver, T.nombres.lotes])
  })
})

describe('C524/C525 · las lecturas', () => {
  it('los lotes son de 7 días y con LIMIT; cada programa una vez', async () => {
    base({ lotes: [{ slug: 'abc', programa_id: 1, nombre: 'Álgebra' }, { slug: 'abc', programa_id: 1, nombre: 'Álgebra' }, { slug: null, programa_id: 2, nombre: 'Física' }] })
    expect(await lotesSinTerminar()).toEqual({ cuantos: 3, programas: [{ clave: 'abc', nombre: 'Álgebra' }, { clave: '2', nombre: 'Física' }] })
    const q = consulta(m.sql.mock.calls[0][0])
    expect(q).toContain("INTERVAL '7 days'")
    expect(q).toContain('LIMIT')
    expect(q).toContain("'fallido', 'cortado'")
  })

  it('los pedidos que se cuentan son solo los que siguen en borrador, como en la lista', async () => {
    await leerParaAtender()
    const q = m.sql.mock.calls.map((c) => consulta(c[0])).find((x) => x.includes('pedidoDeAlumno'))
    expect(q).toContain("estado = 'borrador'")
  })

  it('sin la 080 no hay lotes', async () => {
    m.sql.mockRejectedValue(Object.assign(new Error('x'), { code: '42P01' }))
    expect(await lotesSinTerminar()).toEqual({ cuantos: 0, programas: [] })
  })

  it('leerParaAtender junta las cinco; la que falla queda en null', async () => {
    base({ devolver: [devolver], pedidos: 2 })
    m.faltan.mockReturnValue(['BLOB_READ_WRITE_TOKEN'])
    expect(await leerParaAtender()).toEqual({ devolver: 1, revisar: 0, pedidos: 2, lotes: { cuantos: 0, programas: [] }, respaldoSinConfigurar: true })
    m.sql.mockRejectedValue(new Error('base caída'))
    expect(await leerParaAtender()).toMatchObject({ devolver: null, revisar: null, pedidos: null, lotes: null })
  })
})

describe('C526 · el aviso de la 049', () => {
  it('con 0 generaciones y las columnas puestas, no falta nada', async () => {
    const s = await leerSalud()
    expect(s.dia.sin049).toBeFalsy()
  })

  it('si la consulta falla porque faltan las columnas, sí', async () => {
    const normal = m.sql.getMockImplementation()!
    m.sql.mockImplementation(async (partes: unknown) => {
      if (consulta(partes).includes('preguntas_crudas')) throw Object.assign(new Error('x'), { code: '42703' })
      return normal(partes)
    })
    expect((await leerSalud()).dia.sin049).toBe(true)
  })
})
