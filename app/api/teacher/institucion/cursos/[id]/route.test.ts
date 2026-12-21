import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: { actual: { id: 'doc-1' } as { id: string } | null }, disponibles: vi.fn(), cerrarCurso: vi.fn(), renovarLink: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, cerrarCurso: m.cerrarCurso, renovarLink: m.renovarLink }))

import { PATCH } from './route'

const patch = (id: string, cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'doc-1' }
  m.disponibles.mockResolvedValue(true)
  m.cerrarCurso.mockResolvedValue(true)
  m.renovarLink.mockResolvedValue({ token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T00:00:00.000Z' })
})

describe('PATCH /api/teacher/institucion/cursos/[id] (BZ2)', () => {
  it('la válvula: 404 sin tocar nada', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await patch('4', { accion: 'cerrar' })).status).toBe(404)
    expect(m.cerrarCurso).not.toHaveBeenCalled()
    expect(m.renovarLink).not.toHaveBeenCalled()
  })
  it('sin docente: 401', async () => {
    m.viewer.actual = null
    expect((await patch('4', { accion: 'cerrar' })).status).toBe(401)
  })
  it('renovar devuelve el token una vez; cerrar, ok; siempre con el id de la docente', async () => {
    expect(await (await patch('4', { accion: 'renovar_link' })).json()).toEqual({ token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T00:00:00.000Z' })
    expect(m.renovarLink).toHaveBeenCalledWith('doc-1', 4)
    expect(await (await patch('4', { accion: 'cerrar' })).json()).toEqual({ ok: true })
    expect(m.cerrarCurso).toHaveBeenCalledWith('doc-1', 4)
  })
  it('IDOR: el curso de otra docente, cerrado o inexistente: el mismo 404 vacío', async () => {
    m.renovarLink.mockResolvedValue(null)
    m.cerrarCurso.mockResolvedValue(false)
    for (const accion of ['renovar_link', 'cerrar']) {
      const r = await patch('4', { accion })
      expect(r.status).toBe(404)
      expect(await r.text()).toBe('')
    }
  })
  it.each(['abc', '0', '-1', '1.5', '3000000000'])('un id que no existe (%s): 404 sin consultar', async (id) => {
    expect((await patch(id, { accion: 'cerrar' })).status).toBe(404)
    expect(m.cerrarCurso).not.toHaveBeenCalled()
  })
  it.each([[{}], [{ accion: 'borrar' }], [{ accion: 'cerrar', extra: 1 }], [{ accion: 5 }], [{ accion: 'renovar_link', docenteId: 'otra' }]])('Zod · %j: 400', async (c) => {
    expect((await patch('4', c)).status).toBe(400)
    expect(m.cerrarCurso).not.toHaveBeenCalled()
    expect(m.renovarLink).not.toHaveBeenCalled()
  })
})
