import { beforeEach, describe, expect, it, vi } from 'vitest'

const sql = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql }))

import { institucionDeLaQueSalio } from './institucion-anterior-server'

beforeEach(() => sql.mockReset())

describe('institucionDeLaQueSalio · L37 (C516)', () => {
  it('devuelve el nombre del instituto de esta cuenta, con LIMIT', async () => {
    sql.mockResolvedValue([{ nombre: 'Instituto Demo' }])
    expect(await institucionDeLaQueSalio('doc-1')).toEqual({ nombre: 'Instituto Demo' })
    const [partes, ...valores] = sql.mock.calls[0] as [TemplateStringsArray, ...unknown[]]
    const consulta = partes.join('?')
    expect(consulta).toContain('usada_por = ?')
    expect(consulta).toContain('docente_id = ?')
    expect(consulta).toContain('LIMIT 1')
    expect(valores).toEqual(['doc-1', 'doc-1'])
  })

  it('quien nunca fue de un instituto: null', async () => {
    sql.mockResolvedValue([])
    expect(await institucionDeLaQueSalio('x')).toBeNull()
  })
})
