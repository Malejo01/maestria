import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS492 · El reparto (GET): un diagnóstico ajeno da 404 y no lee el plan ni el último reparto; en uno propio, las dos lecturas
 * del plan arrancan juntas (LS489).
 */
const m = vi.hoisted(() => ({
  bloqueo: vi.fn(),
  plan: vi.fn(),
  propuesta: vi.fn(),
  ultimo: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => ({ id: 'irina', email: 'i@x' })) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/planes-server', () => ({ bloqueoIndividual: m.bloqueo, resumenDelPlan: m.plan }))
vi.mock('@/lib/diagnostico-server', () => ({ diagnosticoDisponible: vi.fn(async () => true) }))
vi.mock('@/lib/reparto-practica-server', () => ({
  crearReparto: vi.fn(),
  proponerDelDiagnostico: m.propuesta,
  tieneLa053: vi.fn(async () => true),
  ultimoReparto: m.ultimo,
}))

import { GET } from './route'

const llamar = () => GET(new Request('http://x/api/teacher/grupos/3/reparto?diagnosticoId=12'), { params: Promise.resolve({ id: '3' }) })

beforeEach(() => Object.values(m).forEach((f) => f.mockReset()))

describe('LS492 · reparto: el permiso va antes que las lecturas', () => {
  it('un diagnóstico o grupo ajeno da 404 y no lee el plan, el bloqueo ni el último reparto', async () => {
    m.propuesta.mockResolvedValue(null)
    const res = await llamar()
    expect(res.status).toBe(404)
    expect(m.bloqueo).not.toHaveBeenCalled()
    expect(m.plan).not.toHaveBeenCalled()
    expect(m.ultimo).not.toHaveBeenCalled()
  })

  it('en uno propio, el bloqueo y el resumen del plan arrancan antes de que termine ninguno', async () => {
    m.propuesta.mockResolvedValue({ grupo: {}, propuesta: { practicas: [], sinPractica: [], noRindieron: [] } })
    m.ultimo.mockResolvedValue(null)
    const abiertas: string[] = []
    let liberar!: () => void
    const puerta = new Promise<void>((r) => (liberar = r))
    m.bloqueo.mockImplementation(async () => { abiertas.push('bloqueo'); await puerta; return null })
    m.plan.mockImplementation(async () => { abiertas.push('plan'); await puerta; return { estado: 'activo', cuestionarios: 0, topeCuestionarios: 10 } })
    const respuesta = llamar()
    await new Promise((r) => setTimeout(r, 20))
    expect(abiertas.sort()).toEqual(['bloqueo', 'plan'])
    liberar()
    expect((await respuesta).status).toBe(200)
  })
})
