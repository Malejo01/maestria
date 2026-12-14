import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS499 · POST /api/avisos-mail/baja. Sin sesión: la autoriza solo el token firmado, y el id de la persona sale del
 * token, nunca del cuerpo (así nadie da de baja a otro con su propio token).
 */
const { aplicarBaja, revertirBaja, tieneLa054, captureRouteFailure } = vi.hoisted(() => ({
  aplicarBaja: vi.fn(),
  revertirBaja: vi.fn(),
  tieneLa054: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/email/preferencias-server', () => ({ aplicarBaja, revertirBaja, tieneLa054 }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { firmarBaja } from '@/lib/email/baja'
import { POST } from './route'

const SECRETO = 'secreto-de-prueba-con-largo-suficiente-0123456789'
const pedido = (token: string | null, cuerpo?: unknown) =>
  new Request(`http://x/api/avisos-mail/baja${token === null ? '' : `?t=${encodeURIComponent(token)}`}`, {
    method: 'POST',
    ...(cuerpo === undefined ? {} : { body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('AUTH_SECRET', SECRETO)
  vi.stubEnv('NEXTAUTH_SECRET', SECRETO)
  tieneLa054.mockResolvedValue(true)
})

describe('LS499 · POST /api/avisos-mail/baja', () => {
  it('sin token, con un token roto o con la firma de otro: 400 y no se toca ninguna preferencia', async () => {
    const bueno = firmarBaja({ userId: 'docente-1', tipo: 'todo' })
    const [carga] = bueno.split('.')
    for (const t of [null, '', 'basura', `${carga}.firma-falsa`, `${bueno}.extra`]) {
      expect((await POST(pedido(t))).status, String(t)).toBe(400)
    }
    expect(aplicarBaja).not.toHaveBeenCalled()
    expect(revertirBaja).not.toHaveBeenCalled()
  })

  it('un token vencido: 400', async () => {
    const viejo = firmarBaja({ userId: 'docente-1', tipo: 'todo' }, new Date('2020-01-01T00:00:00Z'))
    expect((await POST(pedido(viejo))).status).toBe(400)
    expect(aplicarBaja).not.toHaveBeenCalled()
  })

  it('el one-click (sin JSON): baja del tipo del token, con el id del token', async () => {
    const t = firmarBaja({ userId: 'docente-1', tipo: 'practico' as never })
    const res = await POST(pedido(t, 'List-Unsubscribe=One-Click'))
    expect(res.status).toBe(200)
    expect(aplicarBaja).toHaveBeenCalledWith('docente-1', 'practico')
  })

  it('un userId en el cuerpo se ignora: el id sale del token', async () => {
    const t = firmarBaja({ userId: 'docente-1', tipo: 'todo' })
    await POST(pedido(t, { accion: 'todo', userId: 'otra-persona', tipo: 'practico' }))
    expect(aplicarBaja).toHaveBeenCalledOnce()
    expect(aplicarBaja).toHaveBeenCalledWith('docente-1', 'todo')
  })

  it('«volver» deshace la baja del tipo del token', async () => {
    const t = firmarBaja({ userId: 'docente-1', tipo: 'todo' })
    await POST(pedido(t, { accion: 'volver' }))
    expect(revertirBaja).toHaveBeenCalledWith('docente-1', 'todo')
    expect(aplicarBaja).not.toHaveBeenCalled()
  })

  it('sin la migración: 503; con la base caída: 500 y se informa', async () => {
    const t = firmarBaja({ userId: 'docente-1', tipo: 'todo' })
    tieneLa054.mockResolvedValue(false)
    expect((await POST(pedido(t))).status).toBe(503)
    tieneLa054.mockResolvedValue(true)
    aplicarBaja.mockRejectedValue(new Error('x'))
    expect((await POST(pedido(t))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
