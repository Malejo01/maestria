import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L59 (K11) · Con el plan vencido no se manda una tarea ya guardada (salvo en el curso del instituto). */
const { sqlMock, esDeUnCursoSinPlan } = vi.hoisted(() => ({ sqlMock: vi.fn(), esDeUnCursoSinPlan: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/alumnos-docente-server', () => ({ contarAlumnosDelDocente: vi.fn(async () => 40), lugaresDelDocente: vi.fn(async () => ({ total: 40, porTipo: null })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: vi.fn(async () => ({ materias: [], grupos: [] })), esDeUnCursoSinPlan }))

import { bloqueoParaMandar } from './planes-server'

let venceEl = '2020-01-31T00:00:00Z'
beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.ADMIN_EMAILS
  venceEl = '2020-01-31T00:00:00Z'
  esDeUnCursoSinPlan.mockResolvedValue(false)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray) =>
    partes.join('?').includes('plan_nivel') ? [{ plan_nivel: 1, plan_vence_el: venceEl, prueba_iniciada_el: null }] : [],
  )
})

describe('K11 · bloqueoParaMandar', () => {
  it('vencido: 402 con el motivo', async () => {
    const res = await bloqueoParaMandar('doc', 'd@x.com', { grupoId: 9 })
    expect(res?.status).toBe(402)
    expect((await res!.json()).plan.motivo).toBe('vencido')
  })
  it('vencido pero de un curso del instituto: pasa', async () => {
    esDeUnCursoSinPlan.mockResolvedValue(true)
    expect(await bloqueoParaMandar('doc', 'd@x.com', { grupoId: 9 })).toBeNull()
  })
  it('con el plan vigente: pasa', async () => {
    venceEl = '2099-01-01T00:00:00Z'
    expect(await bloqueoParaMandar('doc', 'd@x.com', { grupoId: 9 })).toBeNull()
  })
})
