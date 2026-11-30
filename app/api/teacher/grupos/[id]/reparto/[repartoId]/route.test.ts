import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getTeacherViewer: vi.fn(), leerReparto: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.getTeacherViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/reparto-practica-server', () => ({ leerReparto: m.leerReparto }))

import { GET } from './route'

const leer = (id = '3', repartoId = '41') => GET(new Request('http://x'), { params: Promise.resolve({ id, repartoId }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.getTeacherViewer.mockResolvedValue({ id: 'docente-a' })
  m.leerReparto.mockResolvedValue({ id: 41, classroomId: 3, practicas: [] })
})

describe('GET …/reparto/[repartoId]', () => {
  it('sin docente: 403', async () => {
    m.getTeacherViewer.mockResolvedValue(null)
    expect((await leer()).status).toBe(403)
    expect(m.leerReparto).not.toHaveBeenCalled()
  })

  it.each(['abc', '0'])('reparto %s: 400', async (id) => {
    expect((await leer('3', id)).status).toBe(400)
  })

  it('de otro docente: 404 (se lee con SU id)', async () => {
    m.leerReparto.mockResolvedValue(null)
    expect((await leer()).status).toBe(404)
    expect(m.leerReparto).toHaveBeenCalledWith('docente-a', 41)
  })

  it('de otro grupo: 404', async () => {
    m.leerReparto.mockResolvedValue({ id: 41, classroomId: 77, practicas: [] })
    expect((await leer()).status).toBe(404)
  })

  it('propio: lo devuelve', async () => {
    const res = await leer()
    expect(res.status).toBe(200)
    expect((await res.json()).reparto.id).toBe(41)
  })
})
