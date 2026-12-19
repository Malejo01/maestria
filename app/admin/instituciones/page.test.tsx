/** BV2 · Permisos de /admin/instituciones: quien no es admin recibe 404 y no se lee nada. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, listarInstituciones, obtenerInstitucion, listarProgramas } = vi.hoisted(() => ({
  admin: { actual: null as { email: string } | null },
  listarInstituciones: vi.fn(),
  obtenerInstitucion: vi.fn(),
  listarProgramas: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/portal-institucion-server', () => ({ listarInstituciones, obtenerInstitucion }))
vi.mock('@/lib/programas-compartidos-server', () => ({ listarProgramas }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

import Lista from './page'
import Editor from './[id]/page'

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = null
})

describe('/admin/instituciones · permisos', () => {
  it('la lista: quien no es admin recibe 404 y no se lee nada', async () => {
    await expect(Lista()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(listarInstituciones).not.toHaveBeenCalled()
  })

  it('el editor: quien no es admin recibe 404 y no se lee nada', async () => {
    await expect(Editor({ params: Promise.resolve({ id: '1' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(obtenerInstitucion).not.toHaveBeenCalled()
    expect(listarProgramas).not.toHaveBeenCalled()
  })

  it('el editor: un id mal formado o inexistente es 404 también para el admin', async () => {
    admin.actual = { email: 'a@x' }
    await expect(Editor({ params: Promise.resolve({ id: 'abc' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    obtenerInstitucion.mockResolvedValue(null)
    await expect(Editor({ params: Promise.resolve({ id: '9' }) })).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('la lista sin la 074 no rompe', async () => {
    admin.actual = { email: 'a@x' }
    listarInstituciones.mockResolvedValue('sin_migracion')
    await expect(Lista()).resolves.toBeTruthy()
  })
})
