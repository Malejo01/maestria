import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: null as null | { id: string; isGuest: boolean } }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/db', () => ({ sql: () => { throw new Error('salir no toca la base') } }))

import { POST } from './route'
import { GUEST_COOKIE_NAME } from '@/lib/guest-session'
import { decidirProxy } from '@/lib/decidir-proxy'

beforeEach(() => {
  m.viewer = null
})

const salir = (id?: string) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ id }) }))

describe('POST /api/student/guest/salir', () => {
  it('a un invitado le borra la cookie, sin tocar la base', async () => {
    m.viewer = { id: 'guest_ana', isGuest: true }
    const res = await salir('guest_ana')
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${GUEST_COOKIE_NAME}=;.*Expires=Thu, 01 Jan 1970`))
  })
  it.each([{ id: 'guest_ana', isGuest: false }, null])('a una cuenta o a nadie (%o) no le hace nada', async (viewer) => {
    m.viewer = viewer
    const res = await salir('guest_ana')
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toBeNull()
  })
  it.each(['guest_ana', undefined])('una pantalla vieja (muestra %s) no le cierra la sesión a quien está ahora: 409', async (id) => {
    m.viewer = { id: 'guest_beto', isGuest: true }
    const res = await salir(id)
    expect(res.status).toBe(409)
    expect(res.headers.get('set-cookie')).toBeNull()
  })
  it('el proxy la deja pasar a un invitado (sin sesión de Auth.js)', () => {
    const res = decidirProxy({ nextUrl: new URL('http://x/api/student/guest/salir'), auth: null })
    expect(res.status).toBe(200)
  })
})
