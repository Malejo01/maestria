import { beforeEach, describe, expect, it, vi } from 'vitest'

const getViewer = vi.hoisted(() => vi.fn())
vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'maestria_guest' }))

import { POST } from './route'

beforeEach(() => getViewer.mockReset())

describe('POST /api/i/[slug]/salir', () => {
  it('«No soy»: al invitado le borra la cookie', async () => {
    getViewer.mockResolvedValue({ id: 'guest_1', isGuest: true })
    const r = await POST()
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toMatch(/maestria_guest=;/)
  })

  it('a una cuenta no le toca nada', async () => {
    getViewer.mockResolvedValue({ id: 'u1', isGuest: false })
    const r = await POST()
    expect(r.status).toBe(200)
    expect(r.headers.get('set-cookie')).toBeNull()
  })

  it('sin nadie también responde bien', async () => {
    getViewer.mockResolvedValue(null)
    expect((await POST()).status).toBe(200)
  })
})
