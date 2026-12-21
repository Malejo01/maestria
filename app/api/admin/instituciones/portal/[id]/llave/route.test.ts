import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, obtenerInstitucion, cambiarPortal } = vi.hoisted(() => ({
  admin: { actual: { email: 'a@x' } as { email: string } | null },
  obtenerInstitucion: vi.fn(),
  cambiarPortal: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ obtenerInstitucion, cambiarPortal }))

import { PUT } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const poner = (id: string, cuerpo: unknown) => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), ctx(id))

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { email: 'a@x' }
  obtenerInstitucion.mockResolvedValue({ id: 3, slug: 'demo' })
  cambiarPortal.mockResolvedValue(true)
})

describe('PUT /api/admin/instituciones/portal/[id]/llave', () => {
  it('quien no es admin: 404', async () => {
    admin.actual = null
    expect((await poner('3', { activo: true })).status).toBe(404)
    expect(cambiarPortal).not.toHaveBeenCalled()
  })

  it('prende y apaga', async () => {
    expect(await (await poner('3', { activo: true })).json()).toEqual({ portalActivo: true })
    expect(cambiarPortal).toHaveBeenCalledWith(3, true)
    await poner('3', { activo: false })
    expect(cambiarPortal).toHaveBeenCalledWith(3, false)
  })

  it('sin slug no se prende (409), pero sí se apaga', async () => {
    obtenerInstitucion.mockResolvedValue({ id: 3, slug: null })
    expect((await poner('3', { activo: true })).status).toBe(409)
    expect(cambiarPortal).not.toHaveBeenCalled()
    expect((await poner('3', { activo: false })).status).toBe(200)
  })

  it.each([[{}], [{ activo: 'si' }], [{ activo: 1 }], [[true]]])('cuerpo inválido %j: 400', async (c) => {
    expect((await poner('3', c)).status).toBe(400)
    expect(cambiarPortal).not.toHaveBeenCalled()
  })

  it('inexistente o id malo: 404; sin la 074: 409', async () => {
    obtenerInstitucion.mockResolvedValue(null)
    expect((await poner('3', { activo: true })).status).toBe(404)
    expect((await poner('0', { activo: true })).status).toBe(404)
    obtenerInstitucion.mockResolvedValue('sin_migracion')
    expect((await poner('3', { activo: true })).status).toBe(409)
  })
})
