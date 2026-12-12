import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · /api/student/racha (deuda, sin uso en la interfaz): lee y migra solo la racha de quien está en la sesión. */
const { getViewer, leerRacha, migrarRachaDelNavegador, captureRouteFailure } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  leerRacha: vi.fn(),
  migrarRachaDelNavegador: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/racha-server', () => ({ leerRacha, migrarRachaDelNavegador }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { GET, POST } from './route'

const post = (cuerpo: unknown) => new Request('http://x', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  getViewer.mockResolvedValue({ id: 'alumna-1', isGuest: false })
  leerRacha.mockResolvedValue({ racha: 4 })
  migrarRachaDelNavegador.mockResolvedValue(6)
})

describe('LS499 · /api/student/racha', () => {
  it('sin sesión: 401 en GET y POST, sin leer ni escribir', async () => {
    getViewer.mockResolvedValue(null)
    expect((await GET()).status).toBe(401)
    expect((await POST(post({ delNavegador: 3 }))).status).toBe(401)
    expect(leerRacha).not.toHaveBeenCalled()
    expect(migrarRachaDelNavegador).not.toHaveBeenCalled()
  })

  it('GET: la racha de la sesión; sin fila, null', async () => {
    expect(await (await GET()).json()).toEqual({ racha: 4 })
    expect(leerRacha).toHaveBeenCalledWith('alumna-1')
    leerRacha.mockResolvedValue(null)
    expect(await (await GET()).json()).toEqual({ racha: null })
  })

  it('POST: migra con el id de la sesión; un id en el cuerpo no cuenta', async () => {
    const res = await POST(post({ delNavegador: 3, userId: 'otra' }))
    expect(await res.json()).toEqual({ racha: 6 })
    expect(migrarRachaDelNavegador).toHaveBeenCalledWith('alumna-1', 3)
  })

  it('un invitado usa la racha de su propio id', async () => {
    getViewer.mockResolvedValue({ id: 'guest-1', isGuest: true })
    await GET()
    expect(leerRacha).toHaveBeenCalledWith('guest-1')
  })

  it('la base falla: 500 y se informa, en ambos métodos', async () => {
    leerRacha.mockRejectedValue(new Error('x'))
    migrarRachaDelNavegador.mockRejectedValue(new Error('x'))
    expect((await GET()).status).toBe(500)
    expect((await POST(post({}))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledTimes(2)
  })
})
