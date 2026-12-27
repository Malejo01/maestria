import { beforeEach, describe, expect, it, vi } from 'vitest'

const { canjearLinkPersonal } = vi.hoisted(() => ({ canjearLinkPersonal: vi.fn() }))
vi.mock('@/lib/links-personales-server', () => ({ canjearLinkPersonal }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'maestria_guest', guestCookieOptions: () => ({ httpOnly: true, path: '/' }), signGuestToken: async (id: string) => `${id}.firma` }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const abrir = (token: string) => GET(new Request(`http://x/aula/p/${token}`), { params: Promise.resolve({ token }) })

beforeEach(() => vi.clearAllMocks())

describe('BS0b1 · /aula/p/<token>', () => {
  it('un link vigente firma la cookie del MISMO invitado y manda a «Mis tareas» sin guardar nada en caché', async () => {
    canjearLinkPersonal.mockResolvedValue({ guestId: 'guest_viejo', classroomId: 4 })
    const res = await abrir('T'.repeat(43))
    expect(res.status).toBe(303)
    expect(new URL(res.headers.get('location')!).pathname).toBe('/aulas')
    expect(res.headers.get('set-cookie')).toContain('maestria_guest=guest_viejo.firma')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
  })

  it('vencido, revocado, de otro grupo, de un miembro quitado o de una cuenta con Google: el mismo 404, sin cookie', async () => {
    canjearLinkPersonal.mockResolvedValue(null)
    const res = await abrir('T'.repeat(43))
    expect(res.status).toBe(404)
    expect(res.headers.get('set-cookie')).toBeNull()
    const html = await res.text()
    expect(html).toContain('Este link ya no sirve')
    // EQC1.7: no es un callejón.
    expect(html).toContain('<a href="/">Volver al inicio</a>')
  })

  it('si la base falla, también es el 404 (no se filtra nada)', async () => {
    canjearLinkPersonal.mockRejectedValue(new Error('base caída'))
    const res = await abrir('T'.repeat(43))
    expect(res.status).toBe(404)
    expect(await res.text()).not.toContain('base caída')
  })
})
