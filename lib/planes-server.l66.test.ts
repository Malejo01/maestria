import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L66 · Cuándo se libera un lugar del tope: la tarea contada más vieja que sobra, más la ventana de 30 días. */
const m = vi.hoisted(() => ({ sql: vi.fn(), total: 10, fechaFalla: false }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/avisos-guardados-server', () => ({ avisarMuroAlDocente: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: async () => ({ materias: [], grupos: [] }), esDeUnCursoSinPlan: async () => false }))
vi.mock('@/lib/alumnos-docente-server', () => ({
  contarAlumnosDelDocente: vi.fn(async () => 2),
  lugaresDelDocente: vi.fn(async () => ({ total: 2, porTipo: { particulares: 2, cursos: [] }, porGrupo: new Map() })),
  lugaresPorGrupoDelDocente: vi.fn(async () => new Map()),
}))

import { resumenDelPlan } from './planes-server'

beforeEach(() => {
  vi.stubEnv('ADMIN_EMAILS', '')
  m.total = 10
  m.fechaFalla = false
  m.sql.mockReset().mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('ORDER BY created_at')) {
      if (m.fechaFalla) throw new Error('x')
      // Con 12 contadas y tope 10 hay que esperar a que salga la tercera más vieja.
      return valores.includes(m.total - 10) ? [{ created_at: '2026-12-13T11:07:00.000Z' }] : []
    }
    if (q.includes('FROM ai_usage_log')) return [{ total: m.total }]
    if (q.includes('FROM users')) return [{ plan_nivel: 0, plan_vence_el: null, prueba_iniciada_el: null }]
    return []
  })
})
afterEach(() => vi.unstubAllEnvs())

describe('resumenDelPlan · cuándo vuelve a poder', () => {
  it.each([10, 12])('con %i contadas, 30 días después de la que libera el lugar', async (total) => {
    m.total = total
    expect((await resumenDelPlan('d', null)).vuelveEl).toBe('2027-01-12T11:07:00.000Z')
  })

  it('con lugar todavía no se consulta ni se promete', async () => {
    m.total = 9
    expect((await resumenDelPlan('d', null)).vuelveEl).toBeNull()
    expect(m.sql.mock.calls.some((c) => (c[0] as TemplateStringsArray).join('?').includes('ORDER BY created_at'))).toBe(false)
  })

  it('si la lectura de la fecha falla, sin fecha', async () => {
    m.fechaFalla = true
    expect((await resumenDelPlan('d', null)).vuelveEl).toBeNull()
  })
})
