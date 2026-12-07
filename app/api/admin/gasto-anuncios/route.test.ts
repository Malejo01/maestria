import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getAdminViewer, guardarGasto, quitarGasto, captureRouteFailure } = vi.hoisted(() => ({
  quitarGasto: vi.fn(),
  getAdminViewer: vi.fn(),
  guardarGasto: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getAdminViewer }))
vi.mock('@/lib/embudo-hitos-server', () => ({ guardarGasto, quitarGasto }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { DELETE, POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://localhost/api/admin/gasto-anuncios', { method: 'POST', body: JSON.stringify(cuerpo) })
const valido = { semana: '2026-12-09', canal: 'meta', campana: 'ad-prueba', montoArs: 15000.555 }

beforeEach(() => {
  vi.clearAllMocks()
  getAdminViewer.mockResolvedValue({ id: 'm', email: 'admin@ejemplo.test', displayName: 'Admin', isGuest: false, role: 'DOCENTE' })
  guardarGasto.mockResolvedValue('ok')
  quitarGasto.mockResolvedValue('ok')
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

const quitar = (cuerpo: unknown) => new Request('http://localhost/api/admin/gasto-anuncios', { method: 'DELETE', body: JSON.stringify(cuerpo) })

describe('DELETE /api/admin/gasto-anuncios (AW5)', () => {
  const clave = { semana: '2026-12-09', canal: 'meta', campana: 'ad-prueba' }
  it('para quien no es admin, la ruta no existe y no borra nada', async () => {
    getAdminViewer.mockResolvedValue(null)
    expect((await DELETE(quitar(clave))).status).toBe(404)
    expect(quitarGasto).not.toHaveBeenCalled()
  })
  it('quita por la clave (lunes, canal, campaña normalizada)', async () => {
    const res = await DELETE(quitar(clave))
    expect(res.status).toBe(200)
    expect(quitarGasto).toHaveBeenCalledWith({ semana: '2026-12-07', canal: 'meta', campana: 'AD-PRUEBA' })
  })
  it('sin campaña quita la fila de todo el canal', async () => {
    await DELETE(quitar({ ...clave, campana: null }))
    expect(quitarGasto.mock.calls[0][0].campana).toBe('')
  })
  it('rechaza claves inválidas', async () => {
    for (const malo of [{ canal: 'tele' }, { semana: 'ayer' }, { campana: '<x>' }, { campana: 'A'.repeat(61) }]) {
      expect((await DELETE(quitar({ ...clave, ...malo }))).status).toBe(400)
    }
    expect(quitarGasto).not.toHaveBeenCalled()
  })
  it('sin la 064, 409; si falla la base, 500 registrado', async () => {
    quitarGasto.mockResolvedValue('sin_la_064')
    expect((await DELETE(quitar(clave))).status).toBe(409)
    quitarGasto.mockRejectedValue(new Error('caída'))
    expect((await DELETE(quitar(clave))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalled()
  })
  it('la campaña del POST tiene el mismo tope que la del formulario', async () => {
    expect((await POST(pedido({ ...valido, campana: 'A'.repeat(61) }))).status).toBe(400)
    expect((await POST(pedido({ ...valido, campana: 'A'.repeat(60) }))).status).toBe(200)
  })
})
