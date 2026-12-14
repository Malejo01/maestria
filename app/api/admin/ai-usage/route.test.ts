import { ERRORES_API } from '@/lib/textos'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: null as unknown, readAiUsageReport: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => m.admin }))
vi.mock('@/lib/ai-usage', () => ({ readAiUsageReport: m.readAiUsageReport }))

import { GET } from './route'

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  m.admin = { id: 'admin-1', email: 'admin@example.com' }
  m.readAiUsageReport.mockResolvedValue({ porDia: [], total: 0 })
})

describe('GET /api/admin/ai-usage', () => {
  it('sin ser admin responde 404 y no lee nada: para el resto la ruta no existe', async () => {
    m.admin = null
    const r = await GET()
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({ error: ERRORES_API.noEncontrado })
    expect(m.readAiUsageReport).not.toHaveBeenCalled()
  })

  it('con admin devuelve el informe', async () => {
    const r = await GET()
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ porDia: [], total: 0 })
  })

  it('si la lectura falla, 500 sin el mensaje interno', async () => {
    m.readAiUsageReport.mockRejectedValue(new Error('relation "ai_usage_log" does not exist'))
    const r = await GET()
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('ai_usage_log')
  })
})
