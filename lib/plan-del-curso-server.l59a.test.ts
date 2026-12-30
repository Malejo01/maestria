/** L59 (K9) · Lo que `cursosSinPlan` ya devolvía no cambia; `gruposDeSusCursos` es la misma lectura sin mirar el piloto. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ disponibles: true, pedidos: [] as unknown[][] }))
vi.mock('@/lib/cursos-institucion', () => ({ cursosActivos: () => true }))
vi.mock('@/lib/cursos-institucion-server', () => ({
  cursosDisponibles: vi.fn(async () => m.disponibles),
  cursosDeLaDocente: vi.fn(async () => [{ id: 5, programaId: 40 }, { id: 6, programaId: 41 }]),
}))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (_s: TemplateStringsArray, ...v: unknown[]) => {
    m.pedidos.push(v)
    return [
      { materia_id: 7, grupo_id: 2 },
      { materia_id: 7, grupo_id: 3 },
      { materia_id: 8, grupo_id: null },
    ]
  }),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import * as server from './plan-del-curso-server'

const TODO = { materias: [7, 8], grupos: [2, 3] }
const EN_PILOTO = new Date('2026-12-01T12:00:00Z')
const PASADO = new Date('2030-01-01T12:00:00Z')

beforeEach(() => {
  Object.assign(m, { disponibles: true, pedidos: [] })
  vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2027-03-31')
})
afterEach(() => vi.unstubAllEnvs())

describe('cursosSinPlan, como antes', () => {
  it('en el piloto, las materias y los grupos de todos sus cursos', async () => {
    expect(await server.cursosSinPlan('doc', EN_PILOTO)).toEqual(TODO)
    expect(await server.cursosSinPlanOFalla('doc', EN_PILOTO)).toEqual(TODO)
    expect(m.pedidos).toEqual([['doc', [40, 41]], ['doc', [40, 41]]])
  })

  it('pasado el piloto, nada y sin consultar', async () => {
    expect(await server.cursosSinPlan('doc', PASADO)).toEqual({ materias: [], grupos: [] })
    expect(m.pedidos).toEqual([])
  })
})

describe('gruposDeSusCursos', () => {
  it('vale también pasado el piloto y puede filtrar por un programa', async () => {
    vi.useFakeTimers({ now: PASADO })
    expect(await server.gruposDeSusCursos('doc', 41)).toEqual(TODO)
    expect(m.pedidos).toEqual([['doc', [41]]])
    vi.useRealTimers()
  })

  it('con un programa que no es de sus cursos, o con los cursos apagados, nada', async () => {
    expect(await server.gruposDeSusCursos('doc', 99)).toEqual({ materias: [], grupos: [] })
    m.disponibles = false
    expect(await server.gruposDeSusCursos('doc')).toEqual({ materias: [], grupos: [] })
    expect(m.pedidos).toEqual([])
  })
})
