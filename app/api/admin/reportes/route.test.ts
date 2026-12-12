import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · GET /api/admin/reportes: el buzón es solo del administrador; al resto, 404 sin leer nada. */
const { getAdminViewer, listarReportes, contarNuevos, captureRouteFailure } = vi.hoisted(() => ({
  getAdminViewer: vi.fn(),
  listarReportes: vi.fn(),
  contarNuevos: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer }))
vi.mock('@/lib/reportes-server', () => ({ listarReportes, contarNuevos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { GET } from './route'

const pedir = (query = '') => GET(new Request(`http://x/api/admin/reportes${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  getAdminViewer.mockResolvedValue({ id: 'admin', email: 'admin@x.test' })
  listarReportes.mockResolvedValue([{ id: 1 }])
  contarNuevos.mockResolvedValue(2)
})

describe('LS499 · GET /api/admin/reportes', () => {
  it('quien no es administrador (sin sesión, alumno o docente): 404 y no se lee ningún reporte', async () => {
    getAdminViewer.mockResolvedValue(null)
    const res = await pedir()
    expect(res.status).toBe(404)
    expect(JSON.stringify(await res.json())).not.toContain('reportes')
    expect(listarReportes).not.toHaveBeenCalled()
    expect(contarNuevos).not.toHaveBeenCalled()
  })

  it('el administrador recibe la lista y el contador', async () => {
    const res = await pedir('?estado=nuevo')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ reportes: [{ id: 1 }], nuevos: 2 })
    expect(listarReportes).toHaveBeenCalledWith('nuevo')
  })

  it('un estado desconocido se ignora (lista todo)', async () => {
    await pedir('?estado=cualquiera')
    expect(listarReportes).toHaveBeenCalledWith(null)
  })

  it('?resumen=1 devuelve solo el contador', async () => {
    const res = await pedir('?resumen=1')
    expect(await res.json()).toEqual({ nuevos: 2 })
    expect(listarReportes).not.toHaveBeenCalled()
  })

  it('la lectura falla: 500 y se informa', async () => {
    listarReportes.mockRejectedValue(new Error('x'))
    expect((await pedir()).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
