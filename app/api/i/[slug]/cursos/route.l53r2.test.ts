import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53-r2 · Si «Sumarme» falla después de reclamar, la respuesta igual lleva los borradores (la cookie ya se borró). */
const m = vi.hoisted(() => ({ sumarse: vi.fn(), reclamar: vi.fn() }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 't' }) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => 'guest_a' }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'c1', isGuest: false, displayName: 'Ana' }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/reclamar-invitado-server', () => ({ reclamarInvitado: m.reclamar, nombresParaElTraspaso: async () => null }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, sumarse: m.sumarse }))

import { POST } from './route'

const pedir = () => POST(new Request('http://x/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'a'.repeat(43) }) }), { params: Promise.resolve({ slug: 'demo' }) })
const BORRADORES = { de: ['guest_a'], a: 'c1', materias: { '12': 7 } }

beforeEach(() => m.reclamar.mockResolvedValue({ claimed: true, movedAttempts: 0, movedMemberships: 0, movedResults: 0, materias: { '12': 7 } }))

describe('L53-r2 · cursos', () => {
  it.each([
    ['propio', 409],
    ['tope', 409],
    ['invitado', 401],
    ['otro', 404],
  ])('%s', async (motivo, status) => {
    m.sumarse.mockResolvedValue({ ok: false, motivo })
    const res = await pedir()
    expect(res.status).toBe(status)
    expect((await res.json()).borradores).toEqual(BORRADORES)
  })

  it('si sumarse revienta', async () => {
    m.sumarse.mockRejectedValue(new Error('x'))
    const res = await pedir()
    expect(res.status).toBe(500)
    expect((await res.json()).borradores).toEqual(BORRADORES)
  })
})
