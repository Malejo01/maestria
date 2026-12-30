import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQE7.1 (K14) · «Tu plan» en Mi cuenta. Datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), panel: vi.fn(), fallo: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/plan-del-panel-server', () => ({ planDelPanel: m.panel }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.fallo }))

import type { ResumenDelPlan } from '@/lib/planes'
import { tuPlan } from './tu-plan'
import { leerTuPlan } from './tu-plan-server'

const resumen = (extra: Partial<ResumenDelPlan>) =>
  ({ estado: 'activo', nivel: 1, cupo: 10, alumnos: 3, venceEl: '2027-01-20T15:00:00.000Z', diasRestantes: 22, avisoDePruebaPendiente: false, cupoGratis: 5, topeCuestionarios: 5, cuestionarios: null, docenteNuevo: true, tipo: 'particular', aulaCursos: 0, alumnosPorCurso: 35, permiteIndividual: true, permiteImprimirYMoodle: true, fundadoraDesde: null, ...extra }) as ResumenDelPlan

const ahora = new Date('2026-12-29T15:00:00Z')
const pago = (extra: object = {}) => ({ estado: 'pendiente', creado_el: '2026-12-28T15:00:00Z', revisar: null, ...extra })

beforeEach(() => {
  m.sql.mockReset()
  m.fallo.mockReset()
  m.panel.mockReset().mockResolvedValue({ plan: resumen({}), renovar: null })
})

describe('tuPlan', () => {
  it('pago: el nombre, los alumnos y cuándo vence', () => {
    const p = tuPlan(resumen({}))!
    expect(p.titulo).toMatch(/^Plan Particular/)
    expect(p.lineas[0]).toBe('3 de 10 alumnos')
    expect(p.lineas.filter((l) => /^Vence el /.test(l))).toHaveLength(1)
    expect(p.accion).toBeNull()
  })
  it('por vencer: cuántos días quedan y también la fecha, con «Renovar»', () => {
    const p = tuPlan(resumen({ diasRestantes: 3 }))!
    expect(p.lineas.some((l) => l === 'Vence en 3 días')).toBe(true)
    expect(p.lineas.some((l) => /^Vence el /.test(l))).toBe(true)
    expect(p.accion?.href).toBe('/precios')
  })
  it.each([['gratis', { cuestionarios: 2 }], ['vencido', {}], ['prueba', { diasRestantes: 4 }]] as const)('%s: dice cuál es y cómo seguir', (estado, extra) => {
    const p = tuPlan(resumen({ estado, ...extra }))!
    expect(p.titulo).toBeTruthy()
    expect(p.accion?.href).toBe('/precios')
  })
  it('la prueba también dice la fecha', () => {
    expect(tuPlan(resumen({ estado: 'prueba', diasRestantes: 4 }))!.lineas.filter((l) => /^Vence el /.test(l))).toHaveLength(1)
  })
  it('la cuenta de admin no tiene plan que contar', () => {
    expect(tuPlan(resumen({ estado: 'exento' }))).toBeNull()
  })
})

describe('leerTuPlan · el pago en revisión', () => {
  it('solo cuenta lo que Mercado Pago ya informó', async () => {
    m.sql.mockResolvedValue([])
    expect((await leerTuPlan('d1', null, ahora)).enRevision).toBe(false)
    expect((m.sql.mock.calls[0][0] as string[]).join('?')).toContain('mp_payment_id IS NOT NULL')
  })
  it.each([
    ['de ayer', {}, true],
    ['de hace un mes', { creado_el: '2026-11-28T15:00:00Z' }, false],
    ['de hace un mes, para revisar', { creado_el: '2026-11-28T15:00:00Z', revisar: 'montoDistinto' }, true],
  ])('%s → %s', async (_, extra, esperado) => {
    m.sql.mockResolvedValue([pago(extra)])
    expect((await leerTuPlan('d1', null, ahora)).enRevision).toBe(esperado)
  })
  it('un intento viejo no cuenta si después se acreditó otro; uno cobrado y sin acreditar, sí', async () => {
    m.sql.mockResolvedValue([])
    await leerTuPlan('d1', null, ahora)
    expect((m.sql.mock.calls[0][0] as string[]).join('?')).toMatch(/'revisar' IS NOT NULL OR NOT EXISTS \(\s*SELECT 1 FROM pagos q .*estado = 'aprobado'.*acreditado_el > p\.creado_el/)
  })
  it('sin plan que contar (admin) tampoco dice que hay un pago en revisión', async () => {
    m.panel.mockResolvedValue({ plan: resumen({ estado: 'exento' }), renovar: null })
    m.sql.mockResolvedValue([pago()])
    expect(await leerTuPlan('d1', null, ahora)).toEqual({ plan: null, enRevision: false })
  })
  it('si no se pueden leer los pagos, el plan se ve igual', async () => {
    m.sql.mockRejectedValue(new Error('base caída'))
    const r = await leerTuPlan('d1', null, ahora)
    expect(r).toMatchObject({ enRevision: false, plan: { titulo: expect.stringMatching(/^Plan Particular/) } })
    expect(m.fallo).toHaveBeenCalledTimes(1)
  })
})
