import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: null as unknown, marcarFundadora: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => m.admin }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ marcarFundadora: m.marcarFundadora }))

import { POST } from './route'

const pedir = (body: unknown) => POST(new Request('http://x', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.admin = { id: 'admin-1', email: 'admin@example.com', displayName: 'Admin' }
  m.marcarFundadora.mockResolvedValue(true)
})

describe('POST /api/admin/planes/fundadora', () => {
  it('sin ser admin, 404 y no marca a nadie', async () => {
    m.admin = null
    expect((await pedir({ docenteId: 'd1', fundadora: true })).status).toBe(404)
    expect(m.marcarFundadora).not.toHaveBeenCalled()
  })

  it.each([
    ['sin docenteId', { fundadora: true }],
    ['docenteId vacío', { docenteId: '', fundadora: true }],
    ['docenteId que no es texto', { docenteId: 7, fundadora: true }],
    ['sin fundadora', { docenteId: 'd1' }],
    ['fundadora que no es booleano', { docenteId: 'd1', fundadora: 'true' }],
    ['cuerpo que no es JSON', 'no-json'],
    ['cuerpo nulo', 'null'],
  ])('%s: 400', async (_n, body) => {
    expect((await pedir(body)).status).toBe(400)
    expect(m.marcarFundadora).not.toHaveBeenCalled()
  })

  it('pone y saca la marca, firmada con el email del admin', async () => {
    expect(await (await pedir({ docenteId: 'd1', fundadora: true })).json()).toEqual({ ok: true })
    expect(m.marcarFundadora).toHaveBeenLastCalledWith({ docenteId: 'd1', fundadora: true, marcadoPor: 'admin@example.com' })
    await pedir({ docenteId: 'd1', fundadora: false })
    expect(m.marcarFundadora).toHaveBeenLastCalledWith(expect.objectContaining({ fundadora: false }))
  })

  it('un docente que no existe (o que no es docente): 404 igual', async () => {
    m.marcarFundadora.mockResolvedValue(false)
    const r = await pedir({ docenteId: 'no-existe', fundadora: true })
    expect(r.status).toBe(404)
  })

  it('sin la migración 037: 409', async () => {
    m.marcarFundadora.mockResolvedValue('sin_migracion')
    expect((await pedir({ docenteId: 'd1', fundadora: true })).status).toBe(409)
  })

  it('una falla de la base: 500 sin el detalle', async () => {
    m.marcarFundadora.mockRejectedValue(new Error('password authentication failed'))
    const r = await pedir({ docenteId: 'd1', fundadora: true })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('password')
  })
})
