import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'

const { admin, revocar } = vi.hoisted(() => ({
  admin: { actual: { id: 'admin-1', email: 'admin@ejemplo.test' } as { id: string; email: string } | null },
  revocar: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/instituciones-admin-server', () => ({ revocarInvitacionDelInstituto: revocar }))
vi.mock('@/lib/db', () => ({ sql: vi.fn() }))

import { DELETE } from './route'

const borrar = (id: string, invitacionId: string) =>
  DELETE(new Request('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id, invitacionId }) })

beforeEach(() => {
  vi.clearAllMocks()
  process.env.MAESTRIA_INSTITUCIONES = '1'
  admin.actual = { id: 'admin-1', email: 'admin@ejemplo.test' }
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
})

describe('DELETE /api/admin/instituciones/portal/[id]/invitaciones/[invitacionId]', () => {
  it('sin la variable o sin ser admin: 404 sin tocar la base', async () => {
    delete process.env.MAESTRIA_INSTITUCIONES
    expect((await borrar('1', '2')).status).toBe(404)
    process.env.MAESTRIA_INSTITUCIONES = '1'
    admin.actual = null
    expect((await borrar('1', '2')).status).toBe(404)
    expect(revocar).not.toHaveBeenCalled()
  })

  it.each([['abc', '2'], ['1', 'abc'], ['1', '0'], ['0', '2'], ['1', '99999999999']])('ids mal formados (%s, %s): 404 sin base', async (a, b) => {
    expect((await borrar(a, b)).status).toBe(404)
    expect(revocar).not.toHaveBeenCalled()
  })

  it('204 si la revocó; 404 si no existe, ya se usó o es de otro instituto', async () => {
    revocar.mockResolvedValue(true)
    expect((await borrar('1', '2')).status).toBe(204)
    expect(revocar).toHaveBeenCalledWith(1, 2)
    revocar.mockResolvedValue(false)
    expect((await borrar('1', '2')).status).toBe(404)
    revocar.mockResolvedValue(null)
    expect((await borrar('1', '2')).status).toBe(404)
  })

  it('un fallo de la base: 500', async () => {
    revocar.mockRejectedValue(new Error('boom'))
    expect((await borrar('1', '2')).status).toBe(500)
  })
})
