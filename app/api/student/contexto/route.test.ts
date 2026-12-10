import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: null as { id: string; isGuest: boolean; role?: string | null } | null, escribir: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.escribir }))

import { POST } from './route'

beforeEach(() => m.escribir.mockReset())

describe('POST /api/student/contexto', () => {
  it('sin sesión o invitado: 401 y no escribe', async () => {
    m.viewer = null
    expect((await POST()).status).toBe(401)
    m.viewer = { id: 'g1', isGuest: true }
    expect((await POST()).status).toBe(401)
    expect(m.escribir).not.toHaveBeenCalled()
  })

  it('con cuenta: recalcula y devuelve el contexto', async () => {
    m.viewer = { id: 'u1', isGuest: false, role: 'ALUMNO' }
    m.escribir.mockResolvedValue('materias')
    const res = await POST()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ contexto: 'materias' })
    expect(m.escribir).toHaveBeenCalledWith('u1')
  })

  it('un docente o quien no eligió rol: 403 y no escribe', async () => {
    for (const role of ['DOCENTE', null]) {
      m.viewer = { id: 'u1', isGuest: false, role }
      expect((await POST()).status).toBe(403)
    }
    expect(m.escribir).not.toHaveBeenCalled()
  })

  it('si no se pudo leer: 500', async () => {
    m.viewer = { id: 'u1', isGuest: false, role: 'ALUMNO' }
    m.escribir.mockResolvedValue(null)
    expect((await POST()).status).toBe(500)
  })
})
