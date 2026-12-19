import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, obtenerInstitucion, asignarProgramas } = vi.hoisted(() => ({
  admin: { actual: { email: 'a@x' } as { email: string } | null },
  obtenerInstitucion: vi.fn(),
  asignarProgramas: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ obtenerInstitucion, asignarProgramas }))

import { PUT } from './route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const poner = (id: string, cuerpo: unknown) => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), ctx(id))

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = { email: 'a@x' }
  obtenerInstitucion.mockResolvedValue({ id: 3, slug: 'demo' })
})

describe('PUT /api/admin/instituciones/portal/[id]/programas', () => {
  it('quien no es admin: 404 y no escribe', async () => {
    admin.actual = null
    expect((await poner('3', { programaIds: [1] })).status).toBe(404)
    expect(asignarProgramas).not.toHaveBeenCalled()
  })

  it('asigna los programas', async () => {
    asignarProgramas.mockResolvedValue(2)
    const r = await poner('3', { programaIds: [1, 2] })
    expect(await r.json()).toEqual({ asignados: 2 })
    expect(asignarProgramas).toHaveBeenCalledWith(3, [1, 2])
  })

  it.each([[{}], [{ programaIds: 'x' }], [{ programaIds: [1.5] }], [{ programaIds: [-1] }], [{ programaIds: ['1'] }], [[1]]])('cuerpo inválido %j: 400', async (c) => {
    expect((await poner('3', c)).status).toBe(400)
    expect(asignarProgramas).not.toHaveBeenCalled()
  })

  it('instituto inexistente o id malo: 404; sin la 074: 409', async () => {
    obtenerInstitucion.mockResolvedValue(null)
    expect((await poner('3', { programaIds: [] })).status).toBe(404)
    expect((await poner('abc', { programaIds: [] })).status).toBe(404)
    obtenerInstitucion.mockResolvedValue('sin_migracion')
    expect((await poner('3', { programaIds: [] })).status).toBe(409)
    expect(asignarProgramas).not.toHaveBeenCalled()
  })
})
