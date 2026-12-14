import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · el progreso de los primeros pasos: sin docente 403 y no lee; camino feliz con el id de la docente; si falla la base, 500. */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1' } as { id: string } | null, leer: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/onboarding-docente-server', () => ({ leerOnboardingDocente: m.leer }))

import { GET } from './route'

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.leer.mockReset().mockResolvedValue({ pasos: 3 })
})

describe('GET /api/teacher/onboarding', () => {
  it('sin docente: 403 y no lee', async () => {
    m.docente = null
    expect((await GET()).status).toBe(403)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('camino feliz: lee lo de la docente', async () => {
    expect(await (await GET()).json()).toEqual({ onboarding: { pasos: 3 } })
    expect(m.leer).toHaveBeenCalledWith('docente-1')
  })
  it('falla la base: 500', async () => {
    m.leer.mockRejectedValue(new Error('boom'))
    expect((await GET()).status).toBe(500)
  })
})
