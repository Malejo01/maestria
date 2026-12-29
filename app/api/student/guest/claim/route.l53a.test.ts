import { beforeEach, describe, expect, it, vi } from 'vitest'

/** C652 · La respuesta del reclamo dice de qué invitados a qué cuenta, para pasar los borradores del navegador. */
const m = vi.hoisted(() => ({ reclamar: vi.fn(), nombres: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getSession: async () => ({ user: { id: 'cuenta1', name: 'Ana' } }) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 't' }) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => 'guest_a' }))
vi.mock('@/lib/reclamar-invitado-server', () => ({ reclamarInvitado: m.reclamar, nombresParaElTraspaso: m.nombres }))

import { POST } from './route'

beforeEach(() => m.nombres.mockResolvedValue(null))

describe('L53 · claim.borradores', () => {
  it('reclamado: invitado de la cookie y cuenta', async () => {
    m.reclamar.mockResolvedValue({ claimed: true, movedAttempts: 0, movedMemberships: 0 })
    expect((await (await POST()).json()).borradores).toEqual({ de: ['guest_a'], a: 'cuenta1' })
  })

  it('si siguió un salto, también el vigente', async () => {
    m.reclamar.mockResolvedValue({ claimed: true, movedAttempts: 0, movedMemberships: 0, vigente: 'guest_b' })
    expect((await (await POST()).json()).borradores).toEqual({ de: ['guest_a', 'guest_b'], a: 'cuenta1' })
  })

  it('ya reclamado: no dice nada', async () => {
    m.reclamar.mockResolvedValue({ claimed: false, reason: 'ya_reclamado' })
    expect(await (await POST()).json()).toEqual({ claimed: false, reason: 'ya_reclamado' })
  })
})
