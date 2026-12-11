import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS305 · Si ya se subió el respaldo del día, que falle la limpieza de los viejos no lo tira abajo. */
const m = vi.hoisted(() => ({ del: vi.fn(), put: vi.fn(), list: vi.fn(), capturados: [] as unknown[] }))
vi.mock('@vercel/blob', () => ({ del: m.del, put: m.put, list: m.list }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: (e: unknown) => void m.capturados.push(e) }))
vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    async (strings: TemplateStringsArray) => (strings.join('?').includes('information_schema') ? [{ table_name: 'users' }] : []),
    { query: async () => [{ fila: { id: 'u1' } }] },
  )
  return { sql }
})

import { hacerRespaldo } from './respaldo-server'

describe('hacerRespaldo', () => {
  beforeEach(() => {
    process.env.BLOB_READ_WRITE_TOKEN = 'tok'
    m.put.mockReset().mockResolvedValue({ pathname: 'respaldos-json/maestria-2026-12-10.json.gz' })
    m.list.mockReset().mockResolvedValue({ blobs: [{ pathname: 'respaldos-json/maestria-2026-11-01.json.gz', url: 'u', uploadedAt: '2026-11-01T00:00:00Z' }, { pathname: 'respaldos-json/maestria-2026-12-10.json.gz', url: 'n', uploadedAt: '2026-12-10T06:30:00Z' }] })
    m.del.mockReset().mockRejectedValue(new Error('blob caído'))
    m.capturados.length = 0
  })

  it('el respaldo ya subido cuenta aunque falle borrar los viejos (se avisa, no se tira)', async () => {
    const r = await hacerRespaldo(new Date('2026-12-10T06:30:00Z'))
    expect(r.archivo).toBe('respaldos-json/maestria-2026-12-10.json.gz')
    expect(r.borrados).toBe(0)
    expect(m.capturados.length).toBe(1)
  })
})
