import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L57 (C681): el admin elige el rol del link; la coordinación nunca crea links de coordinación. */
const { admin, docente, deCoordinacion, deAdmin, deLaCoordinacion } = vi.hoisted(() => ({
  admin: vi.fn(), docente: vi.fn(), deCoordinacion: vi.fn(), deAdmin: vi.fn(), deLaCoordinacion: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: admin, getTeacherViewer: docente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/instituciones', async (original) => ({ ...(await original<typeof import('@/lib/instituciones')>()), institucionesActivas: () => true }))
vi.mock('@/lib/instituciones-admin-server', () => ({ crearInvitacionDelAdmin: deAdmin }))
vi.mock('@/lib/invitacion-de-coordinacion-server', () => ({ crearInvitacionDeCoordinacion: deCoordinacion }))
vi.mock('@/lib/instituciones-server', () => ({ crearInvitacion: deLaCoordinacion }))

import { POST as deLaCoordinacionPOST } from '@/app/api/teacher/institucion/invitaciones/route'
import { INSTITUCION } from '@/lib/textos'
import { POST } from './route'

const nueva = { ok: true, id: 5, token: 't', venceEl: new Date('2027-01-05T00:00:00Z') }
const pedir = (cuerpo?: string) => POST(new Request('http://x', { method: 'POST', body: cuerpo }), { params: Promise.resolve({ id: '3' }) })

beforeEach(() => {
  vi.clearAllMocks()
  admin.mockResolvedValue({ id: 'adm' })
  docente.mockResolvedValue({ id: 'coord' })
  deAdmin.mockResolvedValue(nueva)
  deCoordinacion.mockResolvedValue(nueva)
  deLaCoordinacion.mockResolvedValue({ id: 5, token: 't', venceEl: nueva.venceEl })
})

describe('POST del admin', () => {
  it.each([undefined, '{"rol":"docente"}'])('con %s, de docente, como siempre', async (cuerpo) => {
    expect((await pedir(cuerpo)).status).toBe(200)
    expect(deAdmin).toHaveBeenCalledWith(3, 'adm')
    expect(deCoordinacion).not.toHaveBeenCalled()
  })
  it('con rol coordinacion, el link de coordinación', async () => {
    expect((await pedir('{"rol":"coordinacion"}')).status).toBe(200)
    expect(deCoordinacion).toHaveBeenCalledWith(3, 'adm')
    expect(deAdmin).not.toHaveBeenCalled()
  })
  it('otro rol es 400 y no crea nada', async () => {
    expect((await pedir('{"rol":"admin"}')).status).toBe(400)
    expect(deAdmin).not.toHaveBeenCalled()
    expect(deCoordinacion).not.toHaveBeenCalled()
  })
  it('si ya hay coordinación, 409 con su motivo', async () => {
    deCoordinacion.mockResolvedValue({ ok: false, motivo: 'ya_tiene' })
    const res = await pedir('{"rol":"coordinacion"}')
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ error: INSTITUCION.invitar.yaTieneCoordinacion, codigo: 'ya_tiene_coordinacion' })
  })
  it('con el tope, su código, en las dos rutas', async () => {
    const esperado = { error: INSTITUCION.invitar.tope, codigo: 'tope' }
    deCoordinacion.mockResolvedValue({ ok: false, motivo: 'tope' })
    expect(await (await pedir('{"rol":"coordinacion"}')).json()).toEqual(esperado)
    deLaCoordinacion.mockResolvedValue('tope')
    const res = await (deLaCoordinacionPOST as () => Promise<Response>)()
    expect(await res.json()).toEqual(esperado)
  })
})

describe('POST de la coordinación', () => {
  it('aunque pida coordinación, crea uno de docente', async () => {
    const res = await (deLaCoordinacionPOST as (r: Request) => Promise<Response>)(new Request('http://x', { method: 'POST', body: '{"rol":"coordinacion"}' }))
    expect(res.status).toBe(200)
    expect(deLaCoordinacion).toHaveBeenCalledWith('coord')
    expect(deCoordinacion).not.toHaveBeenCalled()
  })
})
