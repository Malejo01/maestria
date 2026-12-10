import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getTeacherViewer = vi.fn()
const revocarInvitacion = vi.fn()
const quitarDocente = vi.fn()
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: () => getTeacherViewer() }))
vi.mock('@/lib/instituciones-server', () => ({
  revocarInvitacion: (...a: unknown[]) => revocarInvitacion(...a),
  quitarDocente: (...a: unknown[]) => quitarDocente(...a),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { DELETE as borrarInvitacion } from '@/app/api/teacher/institucion/invitaciones/[id]/route'
import { DELETE as borrarDocente } from '@/app/api/teacher/institucion/docentes/[id]/route'

const ctx = (id: string) => ({ params: Promise.resolve({ id }) })
const req = new Request('http://localhost/x', { method: 'DELETE' })

beforeEach(() => {
  getTeacherViewer.mockReset()
  revocarInvitacion.mockReset()
  quitarDocente.mockReset()
  process.env.MAESTRIA_INSTITUCIONES = '1'
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
})

describe('las rutas de gestión', () => {
  it('sin MAESTRIA_INSTITUCIONES=1: 404 y ni se mira la sesión', async () => {
    delete process.env.MAESTRIA_INSTITUCIONES
    expect((await borrarInvitacion(req, ctx('1'))).status).toBe(404)
    expect((await borrarDocente(req, ctx('d1'))).status).toBe(404)
    expect(getTeacherViewer).not.toHaveBeenCalled()
    expect(revocarInvitacion).not.toHaveBeenCalled()
    expect(quitarDocente).not.toHaveBeenCalled()
  })

  it('un alumno (sin sesión de docente): 401 y no se toca nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await borrarInvitacion(req, ctx('1'))).status).toBe(401)
    expect((await borrarDocente(req, ctx('d1'))).status).toBe(401)
    expect(revocarInvitacion).not.toHaveBeenCalled()
    expect(quitarDocente).not.toHaveBeenCalled()
  })

  it('una docente que no es coordinación, quitada o de otra institución: 404', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
    revocarInvitacion.mockResolvedValue(null)
    quitarDocente.mockResolvedValue(null)
    expect((await borrarInvitacion(req, ctx('1'))).status).toBe(404)
    expect((await borrarDocente(req, ctx('d1'))).status).toBe(404)
  })

  it('la coordinación: revoca y quita con 200', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'coord-1' })
    revocarInvitacion.mockResolvedValue(true)
    quitarDocente.mockResolvedValue('quitada')
    expect((await borrarInvitacion(req, ctx('15'))).status).toBe(200)
    expect(revocarInvitacion).toHaveBeenCalledWith('coord-1', 15)
    expect((await borrarDocente(req, ctx('d1'))).status).toBe(200)
    expect(quitarDocente).toHaveBeenCalledWith('coord-1', 'd1')
  })

  it('un id de invitación que no es un número no llega al servidor como número válido', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'coord-1' })
    revocarInvitacion.mockResolvedValue(false)
    expect((await borrarInvitacion(req, ctx('1; DROP TABLE x'))).status).toBe(404)
    expect(revocarInvitacion).toHaveBeenCalledWith('coord-1', 0)
  })

  it('quitar a la coordinación: 409; a quien no existe en la institución: 404', async () => {
    getTeacherViewer.mockResolvedValue({ id: 'coord-1' })
    quitarDocente.mockResolvedValue('no_permitido')
    expect((await borrarDocente(req, ctx('coord-1'))).status).toBe(409)
    quitarDocente.mockResolvedValue('no_existe')
    expect((await borrarDocente(req, ctx('nadie'))).status).toBe(404)
  })
})
