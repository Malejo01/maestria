import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const getTeacherViewer = vi.fn()
const getAdminViewer = vi.fn()
const getViewer = vi.fn()
const puedeSumarseComoDocente = vi.fn()
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: () => getTeacherViewer(), getAdminViewer: () => getAdminViewer(), getViewer: () => getViewer() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => false }))
const crearInvitacion = vi.fn()
const unirseConInvitacion = vi.fn()
const vistaDeCoordinacion = vi.fn()
const crearInstitucion = vi.fn()
vi.mock('@/lib/instituciones-server', () => ({
  crearInvitacion: (...a: unknown[]) => crearInvitacion(...a),
  unirseConInvitacion: (...a: unknown[]) => unirseConInvitacion(...a),
  vistaDeCoordinacion: (...a: unknown[]) => vistaDeCoordinacion(...a),
  crearInstitucion: (...a: unknown[]) => crearInstitucion(...a),
  institucionDeLaInvitacion: vi.fn(),
  puedeSumarseComoDocente: (...a: unknown[]) => puedeSumarseComoDocente(...a),
}))
const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...a: unknown[]) => sqlMock(...a) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND')
})
vi.mock('next/navigation', () => ({ notFound: () => notFound() }))

import { POST as invitar } from '@/app/api/teacher/institucion/invitaciones/route'
import { POST as unirse } from '@/app/api/teacher/institucion/unirse/route'
import { POST as altaAdmin } from '@/app/api/admin/instituciones/route'
import InstitucionPage from '@/app/(app)/teacher/institucion/page'

const docente = { id: 'd1', role: 'DOCENTE', isGuest: false, email: 'd@x.com' }
const pedido = (cuerpo: unknown) => new Request('http://x/api', { method: 'POST', body: JSON.stringify(cuerpo) })

beforeEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
  getTeacherViewer.mockResolvedValue(docente)
  getViewer.mockResolvedValue(docente)
  puedeSumarseComoDocente.mockResolvedValue(true)
  getAdminViewer.mockResolvedValue({ ...docente, email: 'admin@x.com' })
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
  vi.clearAllMocks()
})

describe('sin MAESTRIA_INSTITUCIONES: todo da 404 y no se consulta nada', () => {
  it('las tres rutas', async () => {
    expect((await invitar()).status).toBe(404)
    expect((await unirse(pedido({ token: 'x' }))).status).toBe(404)
    expect((await altaAdmin(pedido({ nombre: 'X', coordinacionEmail: 'a@b.c' }))).status).toBe(404)
    expect(crearInvitacion).not.toHaveBeenCalled()
    expect(unirseConInvitacion).not.toHaveBeenCalled()
    expect(crearInstitucion).not.toHaveBeenCalled()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('la página de coordinación', async () => {
    await expect(InstitucionPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(vistaDeCoordinacion).not.toHaveBeenCalled()
  })
})

describe('con la válvula prendida', () => {
  beforeEach(() => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
  })

  it('un docente que no es coordinación no genera invitaciones ni ve la página', async () => {
    crearInvitacion.mockResolvedValue(null)
    vistaDeCoordinacion.mockResolvedValue(null)
    expect((await invitar()).status).toBe(404)
    await expect(InstitucionPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('sin sesión de docente: 401 en las rutas y 404 en la página', async () => {
    getTeacherViewer.mockResolvedValue(null)
    getViewer.mockResolvedValue(null)
    expect((await invitar()).status).toBe(401)
    expect((await unirse(pedido({ token: 'x' }))).status).toBe(401)
    await expect(InstitucionPage()).rejects.toThrow('NEXT_NOT_FOUND')
  })

  it('la coordinación genera un link y recibe el token una vez', async () => {
    crearInvitacion.mockResolvedValue({ token: 'T'.repeat(43), venceEl: new Date('2026-12-14T12:00:00Z') })
    const res = await invitar()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ token: 'T'.repeat(43), venceEl: '2026-12-14T12:00:00.000Z' })
    expect(crearInvitacion).toHaveBeenCalledWith('d1')
  })

  it('unirse: sirve, no sirve (410, sin decir por qué) y ya integra otra (409)', async () => {
    unirseConInvitacion.mockResolvedValueOnce({ ok: true, institucion: 'Instituto Ejemplo' })
    const ok = await unirse(pedido({ token: 'a' }))
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ institucion: 'Instituto Ejemplo', cursos: false })
    unirseConInvitacion.mockResolvedValueOnce({ ok: false, motivo: 'invalido' })
    expect((await unirse(pedido({ token: 'b' }))).status).toBe(410)
    unirseConInvitacion.mockResolvedValueOnce({ ok: false, motivo: 'ya_integra' })
    expect((await unirse(pedido({ token: 'c' }))).status).toBe(409)
    expect(unirseConInvitacion).toHaveBeenCalledWith('d1', 'a')
  })

  it('el alta: un docente que ya integra otra institución da 409, no 500', async () => {
    sqlMock.mockResolvedValue([{ id: 'd2' }])
    crearInstitucion.mockResolvedValue({ ok: false, motivo: 'ya_integra' })
    expect((await altaAdmin(pedido({ nombre: 'X', coordinacionEmail: 'a@b.c' }))).status).toBe(409)
    crearInstitucion.mockResolvedValue({ ok: true, id: 5 })
    const ok = await altaAdmin(pedido({ nombre: 'X', coordinacionEmail: 'a@b.c' }))
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ id: 5 })
  })

  it('invitar: con el tope de invitaciones vigentes, 409 con el mensaje', async () => {
    crearInvitacion.mockResolvedValue('tope')
    const res = await invitar()
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain('20 invitaciones')
  })

  it('el alta de instituciones es solo del administrador', async () => {
    getAdminViewer.mockResolvedValue(null)
    expect((await altaAdmin(pedido({ nombre: 'X', coordinacionEmail: 'a@b.c' }))).status).toBe(404)
    expect(crearInstitucion).not.toHaveBeenCalled()
  })
})
