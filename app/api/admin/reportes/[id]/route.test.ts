import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · PATCH /api/admin/reportes/[id]: solo el administrador cambia el estado de un reporte. */
const { getAdminViewer, cambiarEstadoDeReporte, captureRouteFailure } = vi.hoisted(() => ({
  getAdminViewer: vi.fn(),
  cambiarEstadoDeReporte: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer }))
vi.mock('@/lib/reportes-server', () => ({ cambiarEstadoDeReporte }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { PATCH } from './route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const patch = (cuerpo: unknown) => new Request('http://x', { method: 'PATCH', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  getAdminViewer.mockResolvedValue({ id: 'admin', displayName: 'Ana Admin' })
  cambiarEstadoDeReporte.mockResolvedValue(true)
})

describe('LS499 · PATCH /api/admin/reportes/[id]', () => {
  it('quien no es administrador: 404 y no se cambia nada', async () => {
    getAdminViewer.mockResolvedValue(null)
    expect((await PATCH(patch({ estado: 'visto' }), params('3'))).status).toBe(404)
    expect(cambiarEstadoDeReporte).not.toHaveBeenCalled()
  })

  it('id inválido: 400; estado inválido o cuerpo ilegible: 400', async () => {
    for (const id of ['x', '0', '-1', '99999999999']) expect((await PATCH(patch({ estado: 'visto' }), params(id))).status).toBe(400)
    for (const cuerpo of [{ estado: 'borrado' }, {}, 'no es json']) expect((await PATCH(patch(cuerpo), params('3'))).status).toBe(400)
    expect(cambiarEstadoDeReporte).not.toHaveBeenCalled()
  })

  it('camino feliz: cambia el estado firmando con el nombre de pila del administrador', async () => {
    const res = await PATCH(patch({ estado: 'resuelto', mensaje: 'Listo' }), params('3'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(cambiarEstadoDeReporte).toHaveBeenCalledWith(3, 'resuelto', { mensaje: 'Listo', respondidoPor: 'Ana' })
  })

  it('un reporte que no existe: 404', async () => {
    cambiarEstadoDeReporte.mockResolvedValue(false)
    expect((await PATCH(patch({ estado: 'visto' }), params('3'))).status).toBe(404)
  })

  it('la escritura falla: 500 y se informa', async () => {
    cambiarEstadoDeReporte.mockRejectedValue(new Error('x'))
    expect((await PATCH(patch({ estado: 'visto' }), params('3'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
