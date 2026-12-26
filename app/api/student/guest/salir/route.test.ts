import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: null as null | { isGuest: boolean } }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/db', () => ({ sql: () => { throw new Error('salir no toca la base') } }))

import { POST } from './route'
import { GUEST_COOKIE_NAME } from '@/lib/guest-session'
import { decidirProxy } from '@/lib/decidir-proxy'

beforeEach(() => {
  m.viewer = null
})

describe('POST /api/student/guest/salir', () => {
  it('a un invitado le borra la cookie, sin tocar la base', async () => {
    m.viewer = { isGuest: true }
    const res = await POST()
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toMatch(new RegExp(`^${GUEST_COOKIE_NAME}=;.*Expires=Thu, 01 Jan 1970`))
  })
  it.each([{ isGuest: false }, null])('a una cuenta o a nadie (%o) no le hace nada', async (viewer) => {
    m.viewer = viewer
    expect((await POST()).headers.get('set-cookie')).toBeNull()
  })
  it('el proxy la deja pasar a un invitado (sin sesión de Auth.js)', () => {
    const res = decidirProxy({ nextUrl: new URL('http://x/api/student/guest/salir'), auth: null })
    expect(res.status).toBe(200)
  })
})
