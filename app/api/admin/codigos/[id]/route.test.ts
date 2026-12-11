import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ admin: null as unknown, activarCodigo: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => m.admin }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/codigos-descuento-server', () => ({ activarCodigo: m.activarCodigo }))

import { PATCH } from './route'

const pedir = (id: string, body: unknown) =>
  PATCH(new Request('http://x', { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.admin = { id: 'admin-1', email: 'admin@example.com' }
  m.activarCodigo.mockResolvedValue(true)
})

describe('PATCH /api/admin/codigos/[id]', () => {
  it('sin ser admin, 404 y no toca nada', async () => {
    m.admin = null
    expect((await pedir('3', { activo: false })).status).toBe(404)
    expect(m.activarCodigo).not.toHaveBeenCalled()
  })

  it.each([
    ['id que no es número', 'abc', { activo: true }],
    ['id cero', '0', { activo: true }],
    ['id negativo', '-4', { activo: true }],
    ['id decimal', '2.5', { activo: true }],
    ['sin el campo activo', '3', {}],
    ['activo que no es booleano', '3', { activo: 'si' }],
    ['cuerpo que no es JSON', '3', 'no-json'],
  ])('%s: 400', async (_n, id, body) => {
    expect((await pedir(id, body)).status).toBe(400)
    expect(m.activarCodigo).not.toHaveBeenCalled()
  })

  it('activa y desactiva', async () => {
    expect(await (await pedir('3', { activo: false })).json()).toEqual({ ok: true })
    expect(m.activarCodigo).toHaveBeenLastCalledWith(3, false)
    await pedir('3', { activo: true })
    expect(m.activarCodigo).toHaveBeenLastCalledWith(3, true)
  })

  it('un código que no existe: 404', async () => {
    m.activarCodigo.mockResolvedValue(false)
    expect((await pedir('99', { activo: true })).status).toBe(404)
  })

  it('sin la migración 038: 409', async () => {
    m.activarCodigo.mockResolvedValue('sin_migracion')
    expect((await pedir('3', { activo: true })).status).toBe(409)
  })

  it('una falla de la base: 500 sin el detalle', async () => {
    m.activarCodigo.mockRejectedValue(new Error('conexión rota en db.internal'))
    const r = await pedir('3', { activo: true })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('db.internal')
  })
})
