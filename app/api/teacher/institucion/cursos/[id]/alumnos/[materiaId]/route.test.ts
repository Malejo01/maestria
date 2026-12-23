import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: { actual: { id: 'doc-1' } as { id: string } | null }, disponibles: vi.fn(), quitarAlumno: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, quitarAlumno: m.quitarAlumno }))

import { DELETE } from './route'

const borrar = (id: string, materiaId: string) => DELETE(new Request('http://x', { method: 'DELETE' }), { params: Promise.resolve({ id, materiaId }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'doc-1' }
  m.disponibles.mockResolvedValue(true)
  m.quitarAlumno.mockResolvedValue(true)
})

describe('DELETE /api/teacher/institucion/cursos/[id]/alumnos/[materiaId] (BZ2)', () => {
  it('la válvula: 404', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await borrar('4', '7')).status).toBe(404)
    expect(m.quitarAlumno).not.toHaveBeenCalled()
  })
  it('sin docente: 401', async () => {
    m.viewer.actual = null
    expect((await borrar('4', '7')).status).toBe(401)
  })
  it('quita con el id de la docente de la sesión', async () => {
    expect(await (await borrar('4', '7')).json()).toEqual({ ok: true })
    expect(m.quitarAlumno).toHaveBeenCalledWith('doc-1', 4, 7)
  })
  it('IDOR: curso de otra docente, alumno que no comparte o que no está: el mismo 404 vacío', async () => {
    m.quitarAlumno.mockResolvedValue(false)
    const r = await borrar('4', '7')
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('')
  })
  it.each([['x', '7'], ['4', 'x'], ['0', '7'], ['4', '-1'], ['4', '3000000000']])('ids inválidos (%s, %s): 404 sin consultar', async (a, b) => {
    expect((await borrar(a, b)).status).toBe(404)
    expect(m.quitarAlumno).not.toHaveBeenCalled()
  })
})
