import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getAdminViewer, guardarGasto, captureRouteFailure } = vi.hoisted(() => ({
  getAdminViewer: vi.fn(),
  guardarGasto: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer }))
vi.mock('@/lib/embudo-hitos-server', () => ({ guardarGasto }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://localhost/api/admin/gasto-anuncios', { method: 'POST', body: JSON.stringify(cuerpo) })
const valido = { semana: '2026-12-09', canal: 'meta', campana: 'ad-prueba', montoArs: 15000.555 }

beforeEach(() => {
  vi.clearAllMocks()
  getAdminViewer.mockResolvedValue({ id: 'm', email: 'admin@ejemplo.test', displayName: 'Admin', isGuest: false, role: 'DOCENTE' })
  guardarGasto.mockResolvedValue('ok')
})

describe('POST /api/admin/gasto-anuncios (AW2)', () => {
  it('para quien no es admin, la ruta no existe', async () => {
    getAdminViewer.mockResolvedValue(null)
    expect((await POST(pedido(valido))).status).toBe(404)
    expect(guardarGasto).not.toHaveBeenCalled()
  })
  it('guarda en el lunes de la semana, con la campaña normalizada y quién lo cargó', async () => {
    const res = await POST(pedido(valido))
    expect(res.status).toBe(200)
    expect(guardarGasto).toHaveBeenCalledWith({ semana: '2026-12-07', canal: 'meta', campana: 'AD-PRUEBA', montoArs: 15000.56, cargadoPor: 'admin@ejemplo.test' })
  })
  it('sin campaña guarda vacío (todo el canal)', async () => {
    await POST(pedido({ ...valido, campana: undefined }))
    expect(guardarGasto.mock.calls[0][0].campana).toBe('')
  })
  it('rechaza monto negativo, canal desconocido, semana o campaña inválidas', async () => {
    for (const malo of [{ montoArs: -1 }, { canal: 'tele' }, { semana: 'ayer' }, { campana: '<x>' }, { montoArs: 'mucho' }]) {
      expect((await POST(pedido({ ...valido, ...malo }))).status).toBe(400)
    }
    expect(guardarGasto).not.toHaveBeenCalled()
  })
  it('sin la 064, 409', async () => {
    guardarGasto.mockResolvedValue('sin_la_064')
    expect((await POST(pedido(valido))).status).toBe(409)
  })
  it('si falla la base, 500 y queda registrado', async () => {
    guardarGasto.mockRejectedValue(new Error('caída'))
    expect((await POST(pedido(valido))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalled()
  })
})
