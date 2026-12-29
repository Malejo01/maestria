/**
 * L58 · C687 — Sumarse a un curso crea una materia propia: la cookie de la barra se reescribe, para que «Practicar» vaya a ella.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sumarse: vi.fn(), contexto: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => ({ id: 'alu-1', isGuest: false, displayName: 'Ana' }) }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => null }))
vi.mock('@/lib/reclamar-invitado-server', () => ({ reclamarInvitado: vi.fn(), nombresParaElTraspaso: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true, sumarse: m.sumarse }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: m.contexto }))

import { POST } from './route'

const post = () => POST(new Request('http://x', { method: 'POST', body: JSON.stringify({ token: 'a'.repeat(43) }) }), { params: Promise.resolve({ slug: 'demo' }) })

beforeEach(() => vi.clearAllMocks())

describe('C687 · la cookie de la barra al sumarse', () => {
  it('sumada: se reescribe', async () => {
    m.sumarse.mockResolvedValue({ ok: true, materiaId: 70, curso: 'A', docente: 'D', yaEstaba: false })
    expect((await post()).status).toBe(200)
    expect(m.contexto).toHaveBeenCalledWith('alu-1')
  })

  it('no se sumó: no se toca', async () => {
    m.sumarse.mockResolvedValue({ ok: false, motivo: 'tope' })
    await post()
    expect(m.contexto).not.toHaveBeenCalled()
  })
})
