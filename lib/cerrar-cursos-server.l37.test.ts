import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), tiene: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: (s: TemplateStringsArray, ...v: unknown[]) => m.sql(s.join('?'), v) }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa076: m.tiene }))

import { cursosAbiertosPorPrograma } from './cerrar-cursos-server'

beforeEach(() => {
  vi.clearAllMocks()
  m.tiene.mockResolvedValue(true)
  m.sql.mockResolvedValue([{ programa_id: 5, n: 2 }])
})

describe('L37-a · C509: cuántos cursos abiertos cierra cada programa', () => {
  it('cuenta los abiertos por programa, con LIMIT y sin SELECT *', async () => {
    expect(await cursosAbiertosPorPrograma([5])).toEqual({ 5: 2 })
    const [consulta, valores] = m.sql.mock.calls[0] as [string, unknown[]]
    expect(consulta).toMatch(/cerrado_el IS NULL/)
    expect(consulta).toMatch(/\bLIMIT\b/)
    expect(consulta).not.toMatch(/SELECT \*/)
    expect(valores).toContainEqual([5])
  })

  it('sin ids cuenta todos; sin la 076 no consulta', async () => {
    await cursosAbiertosPorPrograma()
    expect((m.sql.mock.calls[0] as [string, unknown[]])[1]).toEqual([null, null])
    m.sql.mockClear()
    m.tiene.mockResolvedValue(false)
    expect(await cursosAbiertosPorPrograma([5])).toEqual({})
    expect(m.sql).not.toHaveBeenCalled()
  })
})
