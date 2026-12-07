import { beforeEach, describe, expect, it, vi } from 'vitest'

const { viewer, guardar } = vi.hoisted(() => ({ viewer: { valor: null as unknown }, guardar: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.valor }))
vi.mock('@/lib/hitos-server', () => ({ guardarConsentimientoMeta: guardar }))

import { POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://x/api/user/consentimiento-meta', { method: 'POST', body: JSON.stringify(cuerpo) })

beforeEach(() => {
  guardar.mockReset()
  viewer.valor = null
})

describe('POST /api/user/consentimiento-meta (AW3b)', () => {
  it('sin sesión o invitado: 401 y no guarda', async () => {
    expect((await POST(pedido({ valor: true }))).status).toBe(401)
    viewer.valor = { id: 'g', isGuest: true }
    expect((await POST(pedido({ valor: true }))).status).toBe(401)
    expect(guardar).not.toHaveBeenCalled()
  })
  it('cuerpo inválido: 400', async () => {
    viewer.valor = { id: 'u1', isGuest: false }
    expect((await POST(pedido({ valor: 'si' }))).status).toBe(400)
    expect(guardar).not.toHaveBeenCalled()
  })
  it('guarda solo para el propio usuario', async () => {
    viewer.valor = { id: 'u1', isGuest: false }
    expect((await POST(pedido({ valor: false, userId: 'otro' }))).status).toBe(200)
    expect(guardar).toHaveBeenCalledWith('u1', false)
  })
})
