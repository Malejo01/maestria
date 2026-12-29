import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: (s: TemplateStringsArray, ...v: unknown[]) => m.sql(s.join('?'), v) }))

import { cursosCerradosDeLaDocente } from './cursos-institucion-server'

beforeEach(() => vi.clearAllMocks())

describe('L37-a · C510: los cursos cerrados de la docente', () => {
  it('solo los suyos, del instituto donde está, con LIMIT; el motivo solo cuando se sabe', async () => {
    m.sql.mockResolvedValue([
      { id: 1, nombre: 'A', programa: 'P', cerrado_el: '2026-12-01T10:00:00Z', por_archivo: true },
      { id: 2, nombre: 'B', programa: 'P', cerrado_el: '2026-11-01T10:00:00Z', por_archivo: false },
    ])
    expect(await cursosCerradosDeLaDocente('doc-1')).toEqual([
      { id: 1, nombre: 'A', programa: 'P', cerradoEl: '2026-12-01T10:00:00.000Z', motivo: 'archivo' },
      { id: 2, nombre: 'B', programa: 'P', cerradoEl: '2026-11-01T10:00:00.000Z', motivo: null },
    ])
    const [consulta, valores] = m.sql.mock.calls[0] as [string, unknown[]]
    expect(valores).toEqual(['doc-1'])
    expect(consulta).toMatch(/c\.docente_id = \? AND c\.cerrado_el IS NOT NULL/)
    expect(consulta).toMatch(/m\.institucion_id = c\.institucion_id/)
    // «Se archivó»: programa archivado y cierre en el mismo momento del archivo (nunca antes).
    expect(consulta).toMatch(/p\.estado = 'archivado'/)
    expect(consulta).toMatch(/c\.cerrado_el >= p\.actualizado_el/)
    expect(consulta).toMatch(/c\.cerrado_el < p\.actualizado_el \+ INTERVAL '1 minute'/)
    expect(consulta).toMatch(/\bLIMIT\b/)
    expect(consulta).not.toMatch(/SELECT \*/)
  })
})
