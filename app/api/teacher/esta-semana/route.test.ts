import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · «esta semana» del panel: sin docente 403 y no lee; camino feliz con el id de la docente; si falla la base, 500. */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1' } as { id: string } | null, leer: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/esta-semana-server', () => ({ leerEstaSemana: m.leer }))

import { GET } from './route'

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.leer.mockReset().mockResolvedValue({ tareas: 2 })
})

describe('GET /api/teacher/esta-semana', () => {
  it('sin docente: 403 y no lee', async () => {
    m.docente = null
    expect((await GET()).status).toBe(403)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('camino feliz: lee lo de la docente', async () => {
    expect(await (await GET()).json()).toEqual({ tareas: 2 })
    expect(m.leer).toHaveBeenCalledWith('docente-1', null, { conCerradas: true })
  })
  it('falla la base: 500', async () => {
    m.leer.mockRejectedValue(new Error('boom'))
    expect((await GET()).status).toBe(500)
  })
})
