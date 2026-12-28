import { beforeEach, describe, expect, it, vi } from 'vitest'

const viewer = vi.hoisted(() => ({ actual: null as unknown }))
const leer = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/resumen-de-materias-server', () => ({ leerResumenDeMaterias: leer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

beforeEach(() => {
  leer.mockReset()
  viewer.actual = { id: 'u1', isGuest: false }
})

describe('BX5 · GET /api/student/materias-progreso', () => {
  it('sin sesión, 401', async () => {
    viewer.actual = null
    expect((await GET()).status).toBe(401)
  })
  it('un invitado no ve materias, 401', async () => {
    viewer.actual = { id: 'g', isGuest: true }
    expect((await GET()).status).toBe(401)
    expect(leer).not.toHaveBeenCalled()
  })
  it('lee solo las del que pregunta', async () => {
    leer.mockResolvedValue({ materias: [], hayMas: false })
    const res = await GET()
    expect(res.status).toBe(200)
    expect(leer).toHaveBeenCalledWith('u1', { detalle: true, cupo: false })
  })
  it('?detalle=0 pide solo los conteos, sin cupo', async () => {
    leer.mockResolvedValue({ materias: [], hayMas: false })
    await GET(new Request('http://x/api/student/materias-progreso?detalle=0'))
    expect(leer).toHaveBeenCalledWith('u1', { detalle: false, cupo: false })
  })
  it('?cupo=1 lo pide (la lista de «Me preparo solo»)', async () => {
    leer.mockResolvedValue({ materias: [], hayMas: false })
    await GET(new Request('http://x/api/student/materias-progreso?detalle=0&cupo=1'))
    expect(leer).toHaveBeenCalledWith('u1', { detalle: false, cupo: true })
  })
  it('un fallo es 500, no un vacío', async () => {
    leer.mockRejectedValue(new Error('x'))
    expect((await GET()).status).toBe(500)
  })
})
