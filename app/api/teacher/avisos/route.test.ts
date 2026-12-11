import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · los avisos de la docente: GET y POST piden docente (403) y no tocan nada sin ella; camino feliz; si falla la base, 500. */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1', email: 'd@x.invalid' } as { id: string; email: string } | null, leer: vi.fn(), marcar: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/ai-rate-limit', () => ({ isAdminEmail: (e: string) => e === 'admin@x.invalid' }))
vi.mock('@/lib/avisos-docente-server', () => ({ avisosDelDocente: m.leer, marcarAvisosVistos: m.marcar }))

import { GET, POST } from './route'

beforeEach(() => {
  m.docente = { id: 'docente-1', email: 'd@x.invalid' }
  m.leer.mockReset().mockResolvedValue({ avisos: [] })
  m.marcar.mockReset().mockResolvedValue(undefined)
})

describe('/api/teacher/avisos', () => {
  it('GET sin docente: 403 y no lee', async () => {
    m.docente = null
    expect((await GET()).status).toBe(403)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('GET camino feliz: lee lo de la docente y dice si es admin', async () => {
    expect(await (await GET()).json()).toEqual({ avisos: [] })
    expect(m.leer).toHaveBeenCalledWith('docente-1', { esAdmin: false })
    m.docente = { id: 'docente-2', email: 'admin@x.invalid' }
    await GET()
    expect(m.leer).toHaveBeenLastCalledWith('docente-2', { esAdmin: true })
  })
  it('GET falla la base: 500', async () => {
    m.leer.mockRejectedValue(new Error('boom'))
    expect((await GET()).status).toBe(500)
  })
  it('POST sin docente: 403 y no escribe', async () => {
    m.docente = null
    expect((await POST()).status).toBe(403)
    expect(m.marcar).not.toHaveBeenCalled()
  })
  it('POST camino feliz: marca como vistos los de la docente', async () => {
    expect(await (await POST()).json()).toEqual({ ok: true })
    expect(m.marcar).toHaveBeenCalledWith('docente-1')
  })
  it('POST falla la base: 500', async () => {
    m.marcar.mockRejectedValue(new Error('boom'))
    expect((await POST()).status).toBe(500)
  })
})
