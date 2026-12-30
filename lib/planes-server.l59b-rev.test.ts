import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L59 (K14) · Lo que «Tu plan» de Mi cuenta necesita: el plan, el vencimiento y si hay un pago en revisión. */
const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/alumnos-docente-server', () => ({ contarAlumnosDelDocente: vi.fn(async () => 3), lugaresDelDocente: vi.fn(async () => ({ total: 3, porTipo: null })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: vi.fn(async () => ({ materias: [], grupos: [] })), esDeUnCursoSinPlan: vi.fn(async () => false) }))

import { bloqueoParaMandar, tuPlan } from './planes-server'

const AHORA = new Date('2026-12-30T12:00:00Z')
let venceEl = '2099-01-01T00:00:00Z'
let pagos: Record<string, unknown>[] | Error = []
const consultas = () => sqlMock.mock.calls.map((c) => (c[0] as string[]).join('?'))

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.ADMIN_EMAILS
  venceEl = '2099-01-01T00:00:00Z'
  pagos = []
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) => {
    const texto = partes.join('?')
    if (texto.includes('FROM pagos')) {
      if (pagos instanceof Error) throw pagos
      return pagos
    }
    if (texto.includes('plan_nivel')) return [{ plan_nivel: 1, plan_vence_el: venceEl, prueba_iniciada_el: null }]
    return [{ email: 'd@ejemplo.test' }]
  })
})

describe('K14 · tuPlan', () => {
  it('el plan y su vencimiento, sin pagos en revisión', async () => {
    expect(await tuPlan('doc', AHORA)).toMatchObject({ estado: 'activo', nivel: 1, tipo: 'particular', venceEl: '2099-01-01T00:00:00.000Z', pagoEnRevision: false })
  })
  it('un pendiente que Mercado Pago ya conoce está en revisión', async () => {
    pagos = [{ estado: 'pendiente', creado_el: '2026-12-29T12:00:00Z', revisar: null }]
    expect((await tuPlan('doc', AHORA)).pagoEnRevision).toBe(true)
    // Un checkout abandonado no tiene pago en Mercado Pago: no se cuenta.
    expect(consultas().find((q) => q.includes('FROM pagos'))).toMatch(/mp_payment_id IS NOT NULL OR/)
  })
  it('pasados los días para pagar ya no, salvo que esté para revisar', async () => {
    pagos = [{ estado: 'pendiente', creado_el: '2026-12-01T12:00:00Z', revisar: null }]
    expect((await tuPlan('doc', AHORA)).pagoEnRevision).toBe(false)
    pagos = [{ estado: 'pendiente', creado_el: '2026-12-01T12:00:00Z', revisar: 'montoDistinto' }]
    expect((await tuPlan('doc', AHORA)).pagoEnRevision).toBe(true)
  })
  it('sin la tabla de pagos, no hay nada en revisión', async () => {
    pagos = Object.assign(new Error('no existe'), { code: '42P01' })
    expect((await tuPlan('doc', AHORA)).pagoEnRevision).toBe(false)
  })
})

describe('K11 · el 402 se reconoce en la pantalla', () => {
  it('trae un código estable', async () => {
    venceEl = '2020-01-01T00:00:00Z'
    const res = await bloqueoParaMandar('doc', 'd@ejemplo.test')
    expect((await res!.json()).codigo).toBe('planVencido')
  })
})
