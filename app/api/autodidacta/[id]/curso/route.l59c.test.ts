/** L59 · O2: PUT { sumaEnTotales } en una materia de un curso cerrado. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: vi.fn(), sumar: vi.fn(), consentir: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.viewer }))
vi.mock('@/lib/curso-cerrado-server', () => ({ cambiarSumaEnTotales: m.sumar }))
vi.mock('@/lib/curso-de-la-materia-server', () => ({ leerCursoDeLaMateria: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, cambiarConsentimientoDelCurso: m.consentir, salir: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { PUT } from './route'

const poner = (cuerpo: unknown) => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id: '7' }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.mockResolvedValue({ id: 'u' })
  m.sumar.mockResolvedValue(false)
})

describe('PUT sumaEnTotales', () => {
  it('cambia solo lo suyo y devuelve cómo quedó', async () => {
    const res = await poner({ sumaEnTotales: false })
    expect(await res.json()).toEqual({ sumaEnTotales: false })
    expect(m.sumar).toHaveBeenCalledWith('u', 7, false)
    expect(m.consentir).not.toHaveBeenCalled()
  })

  it('una materia sin casilla, 404', async () => {
    m.sumar.mockResolvedValue(null)
    expect((await poner({ sumaEnTotales: true })).status).toBe(404)
  })

  it('sin cuenta, 401; mezclado con el consentimiento, 400', async () => {
    expect((await poner({ sumaEnTotales: true, compartir: true })).status).toBe(400)
    m.viewer.mockResolvedValue({ id: 'u', isGuest: true })
    expect((await poner({ sumaEnTotales: true })).status).toBe(401)
    expect(m.sumar).not.toHaveBeenCalled()
  })
})
