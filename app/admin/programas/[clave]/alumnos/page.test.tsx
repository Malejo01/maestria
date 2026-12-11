import { beforeEach, describe, expect, it, vi } from 'vitest'

const { admin, obtenerPrograma, leerVista } = vi.hoisted(() => ({ admin: { actual: { email: 'a@x' } as { email: string } | null }, obtenerPrograma: vi.fn(), leerVista: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => admin.actual }))
vi.mock('@/lib/programas-compartidos-server', () => ({ obtenerPrograma }))
vi.mock('@/lib/progreso-compartido-server', () => ({ leerVistaDelPrograma: leerVista }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

import Pagina from './page'

const params = Promise.resolve({ clave: 'abcdefg' })
beforeEach(() => {
  admin.actual = { email: 'a@x' }
  obtenerPrograma.mockReset()
  leerVista.mockReset()
  obtenerPrograma.mockResolvedValue({ id: 3, nombre: 'Análisis Ficticio', temario: [] })
  leerVista.mockResolvedValue({ numeros: { entraron: 0, hicieronElDiagnostico: 0, practicaronDosOMas: 0, rindieron: 0, aceptaron: 0 }, alumnos: [] })
})

describe('/admin/programas/[slug]/alumnos (BR3): permisos', () => {
  it('quien no es admin (otro docente, alumno, anónimo) recibe 404 y no se lee nada', async () => {
    admin.actual = null
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
    expect(obtenerPrograma).not.toHaveBeenCalled()
    expect(leerVista).not.toHaveBeenCalled()
  })
  it('programa inexistente: 404', async () => {
    obtenerPrograma.mockResolvedValue(null)
    await expect(Pagina({ params })).rejects.toThrow('NEXT_NOT_FOUND')
  })
  it('el admin lo ve', async () => {
    await expect(Pagina({ params })).resolves.toBeTruthy()
    expect(leerVista).toHaveBeenCalledWith(3, [])
  })
})
