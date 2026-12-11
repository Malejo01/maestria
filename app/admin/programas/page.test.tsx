/**
 * LS263 · Las dos páginas de /admin/programas que no tenían prueba de permisos: quien no es admin recibe 404 y no se lee nada
 * (ni la lista, ni un programa por slug —publicado o no—, ni los códigos de descuento).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, listarProgramas, obtenerPrograma, listarCodigos } = vi.hoisted(() => ({
  admin: { actual: { email: 'a@x' } as { email: string } | null },
  listarProgramas: vi.fn(),
  obtenerPrograma: vi.fn(),
  listarCodigos: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/programas-compartidos-server', () => ({ listarProgramas, obtenerPrograma }))
vi.mock('@/lib/codigos-descuento-server', () => ({ listarCodigos }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

import Lista from './page'
import Editor from './[clave]/page'

beforeEach(() => {
  vi.clearAllMocks()
  admin.actual = null
})

describe('/admin/programas · permisos (LS263)', () => {
  it('la lista: quien no es admin recibe 404 y no se lee nada', async () => {
    await expect(Lista()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(listarProgramas).not.toHaveBeenCalled()
  })

  it('el editor: quien no es admin recibe 404 y no se lee el programa (publicado, borrador o archivado) ni los códigos', async () => {
    await expect(Editor({ params: Promise.resolve({ clave: 'abcdefg' }) })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(obtenerPrograma).not.toHaveBeenCalled()
    expect(listarCodigos).not.toHaveBeenCalled()
  })
})
