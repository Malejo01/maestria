import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  leerReparto: vi.fn(),
  deshacerReparto: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/reparto-practica-server', () => ({ leerReparto: m.leerReparto, deshacerReparto: m.deshacerReparto }))

import { POST } from './route'

const deshacer = (id = '3', repartoId = '41') => POST(new Request('http://x', { method: 'POST' }), { params: Promise.resolve({ id, repartoId }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a' })
  m.leerReparto.mockResolvedValue({ id: 41, classroomId: 3 })
  m.deshacerReparto.mockResolvedValue({ retiradas: 2, cerradas: 1, descartadas: 0, fueraDePlazo: 0 })
})

describe('POST …/reparto/[repartoId]/deshacer', () => {
  it('sin docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await deshacer()).status).toBe(403)
    expect(m.deshacerReparto).not.toHaveBeenCalled()
  })

  it.each(['abc', '0', '-1'])('reparto %s: 400', async (id) => {
    expect((await deshacer('3', id)).status).toBe(400)
    expect(m.deshacerReparto).not.toHaveBeenCalled()
  })

  it('reparto de otro docente: 404, leído con SU id, y no deshace', async () => {
    m.leerReparto.mockResolvedValue(null)
    expect((await deshacer()).status).toBe(404)
    expect(m.leerReparto).toHaveBeenCalledWith('docente-a', 41)
    expect(m.deshacerReparto).not.toHaveBeenCalled()
  })

  it('reparto de otro grupo (la URL miente): 404 y no deshace', async () => {
    m.leerReparto.mockResolvedValue({ id: 41, classroomId: 99 })
    expect((await deshacer()).status).toBe(404)
    expect(m.deshacerReparto).not.toHaveBeenCalled()
  })

  it('deshace y devuelve cuántas se retiraron, cerraron, descartaron y quedaron fuera de plazo', async () => {
    const res = await deshacer()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, retiradas: 2, cerradas: 1, descartadas: 0, fueraDePlazo: 0 })
    expect(m.deshacerReparto).toHaveBeenCalledWith('docente-a', 41)
  })

  it('fuera de las 24 h: 200 con fueraDePlazo y sin retirar ni cerrar nada', async () => {
    m.deshacerReparto.mockResolvedValue({ retiradas: 0, cerradas: 0, descartadas: 0, fueraDePlazo: 3 })
    const cuerpo = await (await deshacer()).json()
    expect(cuerpo).toMatchObject({ retiradas: 0, cerradas: 0, fueraDePlazo: 3 })
  })

  it('ya se había deshecho: 409', async () => {
    m.deshacerReparto.mockResolvedValue(null)
    expect((await deshacer()).status).toBe(409)
  })

  it('deshacer dos veces seguidas: la primera 200 y la segunda 409', async () => {
    m.deshacerReparto.mockResolvedValueOnce({ retiradas: 1, cerradas: 0, descartadas: 0, fueraDePlazo: 0 }).mockResolvedValueOnce(null)
    expect((await deshacer()).status).toBe(200)
    expect((await deshacer()).status).toBe(409)
  })

  it('un error del servidor: 500', async () => {
    m.deshacerReparto.mockRejectedValue(new Error('boom'))
    expect((await deshacer()).status).toBe(500)
  })
})
