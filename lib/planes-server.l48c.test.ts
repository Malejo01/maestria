import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-5 (J2): lo generado para la materia de un curso del instituto no consume el tope del plan gratis. */
const { sqlMock, cursosSinPlan } = vi.hoisted(() => ({ sqlMock: vi.fn(), cursosSinPlan: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/alumnos-docente-server', () => ({ contarAlumnosDelDocente: vi.fn(async () => 0) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan, esDeUnCursoSinPlan: vi.fn(async () => false) }))

import { resumenDelPlan } from './planes-server'

/** Las filas de generación: 3 de la materia 12 (instituto), 2 de la 30 (personal) y 1 sin materia. */
const FILAS = [12, 12, 12, 30, 30, null]
let tiene085 = true
const contadas: string[] = []

beforeEach(() => {
  vi.clearAllMocks()
  delete process.env.ADMIN_EMAILS
  tiene085 = true
  contadas.length = 0
  cursosSinPlan.mockResolvedValue({ materias: [12], grupos: [] })
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('FROM ai_usage_log')) {
      contadas.push(q)
      if (!q.includes('teacher_program_id')) return [{ total: FILAS.length }]
      if (!tiene085) throw Object.assign(new Error('column does not exist'), { code: '42703' })
      const fuera = valores.find(Array.isArray) as number[]
      return [{ total: FILAS.filter((m) => m === null || !fuera.includes(m)).length }]
    }
    if (q.includes('plan_nivel')) return [{ plan_nivel: 0, plan_vence_el: '2020-01-31T00:00:00Z', prueba_iniciada_el: '2020-01-01T00:00:00Z' }]
    return []
  })
})
afterEach(() => vi.unstubAllEnvs())

const usados = async () => (await resumenDelPlan('doc', 'd@x.com')).cuestionarios

describe('el tope de cuestionarios', () => {
  it('no cuenta los de la materia del instituto; los personales y los sin materia, sí', async () => {
    expect(await usados()).toBe(3)
  })
  it('sin cursos del instituto (o pasado el piloto) se cuenta todo y no se mira la columna', async () => {
    cursosSinPlan.mockResolvedValue({ materias: [], grupos: [] })
    expect(await usados()).toBe(6)
    expect(contadas.every((q) => !q.includes('teacher_program_id'))).toBe(true)
  })
  it('sin la 085 se cuenta como hoy', async () => {
    tiene085 = false
    expect(await usados()).toBe(6)
  })
})
