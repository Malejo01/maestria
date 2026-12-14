import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · los referidos de la docente: sin docente 401 y no lee; el link usa el sitio y escapa el código; si falla la base, `activo: false` (nunca rompe el panel). */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1' } as { id: string } | null, leer: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ misReferidos: m.leer }))
vi.mock('@/lib/sitio', () => ({ urlDelSitio: () => 'https://sitio.test' }))

import { GET } from './route'

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.leer.mockReset().mockResolvedValue({ activo: true, codigo: 'AB C&1' })
})

describe('GET /api/teacher/referidos', () => {
  it('sin docente: 401 y no lee', async () => {
    m.docente = null
    expect((await GET()).status).toBe(401)
    expect(m.leer).not.toHaveBeenCalled()
  })
  it('camino feliz: lee lo de la docente y arma el link con el código escapado', async () => {
    const cuerpo = await (await GET()).json()
    expect(m.leer).toHaveBeenCalledWith('docente-1')
    expect(cuerpo.link).toBe('https://sitio.test/?ref=AB%20C%261')
  })
  it('sin código: link nulo', async () => {
    m.leer.mockResolvedValue({ activo: false, codigo: null })
    expect((await (await GET()).json()).link).toBeNull()
  })
  it('falla la base: 200 con activo false', async () => {
    m.leer.mockRejectedValue(new Error('boom'))
    const res = await GET()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ activo: false })
  })
})
