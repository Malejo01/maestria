import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, leerOpiniones } = vi.hoisted(() => ({ admin: { actual: { email: 'a@x' } as { email: string } | null }, leerOpiniones: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/opiniones-server', () => ({ leerOpiniones }))
vi.mock('@/lib/progreso-compartido-server', () => ({ decideNombreConsentido: async () => () => false }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

import OpinionesAdminPage from './page'

beforeEach(() => {
  admin.actual = { email: 'a@x' }
  leerOpiniones.mockReset()
  leerOpiniones.mockResolvedValue([])
})

describe('/admin/opiniones (BR4): permisos', () => {
  it('quien no es admin recibe 404 y no se lee nada', async () => {
    admin.actual = null
    await expect(OpinionesAdminPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(leerOpiniones).not.toHaveBeenCalled()
  })
  it('el admin ve la página', async () => {
    await expect(OpinionesAdminPage()).resolves.toBeTruthy()
    expect(leerOpiniones).toHaveBeenCalled()
  })
})
