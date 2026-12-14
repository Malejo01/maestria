import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ getViewer: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))

import { GET } from './route'

beforeEach(() => vi.clearAllMocks())

describe('GET /api/student/viewer', () => {
  it('con cuenta: el id y que no es invitado, sin email ni nombre', async () => {
    m.getViewer.mockResolvedValue({ id: 'ana', isGuest: false, email: 'ana@example.com', displayName: 'Ana Pérez', role: 'ALUMNO' })
    const r = await GET()
    expect(await r.json()).toEqual({ id: 'ana', isGuest: false })
    expect(r.headers.get('cache-control')).toBe('no-store')
  })

  it('invitado: su id y que es invitado', async () => {
    m.getViewer.mockResolvedValue({ id: 'invitado-1', isGuest: true, email: null, displayName: 'Lu' })
    expect(await (await GET()).json()).toEqual({ id: 'invitado-1', isGuest: true })
  })

  it('sin sesión: 200 con id nulo (no es un error, el cuestionario anda igual)', async () => {
    m.getViewer.mockResolvedValue(null)
    const r = await GET()
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ id: null, isGuest: false })
  })

  it('si falla la lectura de la sesión: id nulo y 200, nunca el error, y sin caché', async () => {
    m.getViewer.mockRejectedValue(new Error('base caída en db.interna'))
    const r = await GET()
    expect(r.status).toBe(200)
    expect(JSON.stringify(await r.json())).not.toContain('db.interna')
    expect(r.headers.get('cache-control')).toBe('no-store')
  })
})
