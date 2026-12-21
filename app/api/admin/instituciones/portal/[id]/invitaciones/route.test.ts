import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

const { admin, crear } = vi.hoisted(() => ({
  admin: { actual: { id: 'admin-1', email: 'admin@ejemplo.test' } as { id: string; email: string } | null },
  crear: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/instituciones-admin-server', () => ({ crearInvitacionDelAdmin: crear }))
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))

import { POST } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const post = (id: string) => POST(new Request('http://x', { method: 'POST' }), ctx(id))

beforeEach(() => {
  vi.clearAllMocks()
  process.env.MAESTRIA_INSTITUCIONES = '1'
  admin.actual = { id: 'admin-1', email: 'admin@ejemplo.test' }
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
})

describe('POST /api/admin/instituciones/portal/[id]/invitaciones', () => {
  it('sin la variable: 404 sin leer nada', async () => {
    delete process.env.MAESTRIA_INSTITUCIONES
    expect((await post('1')).status).toBe(404)
    expect(crear).not.toHaveBeenCalled()
  })

  it('sin sesión, docente o alumno (getAdminViewer da null): 404 sin tocar la base', async () => {
    admin.actual = null
    expect((await post('1')).status).toBe(404)
    expect(crear).not.toHaveBeenCalled()
  })

  it.each(['abc', '0', '-1', '1.5', '99999999999'])('un id mal formado (%s): 404 y no llega a la base', async (id) => {
    expect((await post(id)).status).toBe(404)
    expect(crear).not.toHaveBeenCalled()
  })

  it('200: el cuerpo tiene token y venceEl y nada más; el creador es el admin', async () => {
    crear.mockResolvedValue({ ok: true, token: 'tok', venceEl: new Date('2026-12-28T12:00:00Z') })
    const r = await post('3')
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ token: 'tok', venceEl: '2026-12-28T12:00:00.000Z' })
    expect(crear).toHaveBeenCalledWith(3, 'admin-1')
  })

  it('409 con el tope, 404 si el instituto no existe o no tiene slug, 404 apagado', async () => {
    crear.mockResolvedValue({ ok: false, motivo: 'tope' })
    expect((await post('3')).status).toBe(409)
    crear.mockResolvedValue({ ok: false, motivo: 'no_existe' })
    expect((await post('3')).status).toBe(404)
    crear.mockResolvedValue({ ok: false, motivo: 'apagado' })
    expect((await post('3')).status).toBe(404)
  })

  it('un fallo de la base: 500 sin el token', async () => {
    crear.mockRejectedValue(new Error('boom'))
    const r = await post('3')
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toMatch(/token/i)
  })

  it('el pedido de admin va antes de cualquier lectura (la fuente)', () => {
    const f = readFileSync(join(__dirname, 'route.ts'), 'utf8')
    expect(f.indexOf('getAdminViewer()')).toBeGreaterThan(-1)
    expect(f.indexOf('getAdminViewer()')).toBeLessThan(f.indexOf('crearInvitacionDelAdmin('))
    expect(f).not.toMatch(/console\./)
  })
})
