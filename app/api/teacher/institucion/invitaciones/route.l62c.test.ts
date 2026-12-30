import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L62-6 · Las dos rutas anotan el rótulo después de crear la invitación. */
const m = vi.hoisted(() => ({ crear: vi.fn(), crearAdmin: vi.fn(), guardar: vi.fn(), mia: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'coord' }), getAdminViewer: async () => ({ id: 'admin' }) }))
vi.mock('@/lib/instituciones-server', () => ({ crearInvitacion: m.crear, miInstitucion: m.mia }))
vi.mock('@/lib/instituciones-admin-server', () => ({ crearInvitacionDelAdmin: m.crearAdmin }))
vi.mock('@/lib/invitacion-de-coordinacion-server', () => ({ crearInvitacionDeCoordinacion: vi.fn() }))
vi.mock('@/lib/rotulo-de-invitacion-server', () => ({ guardarParaQuien: m.guardar }))

import { POST as coordinacion } from './route'
import { POST as admin } from '@/app/api/admin/instituciones/portal/[id]/invitaciones/route'

const pedido = (cuerpo?: unknown) => new Request('http://x', { method: 'POST', ...(cuerpo ? { body: JSON.stringify(cuerpo) } : {}) })
const delAdmin = (cuerpo?: unknown) => admin(pedido(cuerpo), { params: Promise.resolve({ id: '3' }) })

beforeEach(() => {
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  const invitacion = { id: 9, token: 't', venceEl: new Date('2027-01-10T00:00:00Z') }
  m.crear.mockReset().mockResolvedValue(invitacion)
  m.crearAdmin.mockReset().mockResolvedValue({ ok: true, ...invitacion })
  m.mia.mockReset().mockResolvedValue({ id: 3, rol: 'coordinacion' })
  m.guardar.mockReset()
})

describe('L62-6 · rutas', () => {
  it('con rótulo, lo guardan', async () => {
    expect((await coordinacion(pedido({ paraQuien: 'Ana' }))).status).toBe(200)
    expect(m.guardar).toHaveBeenLastCalledWith(3, 9, 'Ana')
    expect((await delAdmin({ paraQuien: 'Beto' })).status).toBe(200)
    expect(m.guardar).toHaveBeenLastCalledWith(3, 9, 'Beto')
  })

  it('sin rótulo no tocan nada más', async () => {
    await coordinacion(pedido())
    await delAdmin()
    expect(m.guardar).not.toHaveBeenCalled()
  })

  it('demasiado largo: 400 y no se crea la invitación', async () => {
    const paraQuien = 'a'.repeat(81)
    expect((await coordinacion(pedido({ paraQuien }))).status).toBe(400)
    expect((await delAdmin({ paraQuien })).status).toBe(400)
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.crearAdmin).not.toHaveBeenCalled()
  })
})
