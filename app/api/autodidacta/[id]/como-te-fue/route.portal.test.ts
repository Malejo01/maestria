import { beforeEach, describe, expect, it, vi } from 'vitest'

/** COM6b · El invitado del portal contesta «¿Cómo te fue?» solo sobre su materia del portal (viewerParaMateriaDe, como los otros caminos). */
const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'g1', isGuest: true } as { id: string; isGuest: boolean } | null },
  portal: { actual: { slug: 'demo', nombre: 'Instituto Demo' } as { slug: string; nombre: string } | null },
  guardarResultadoDelPortal: vi.fn(),
  guardarResultadoDeExamen: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/portal-materia-server', () => ({
  viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (!v ? null : !v.isGuest ? { viewer: v, portal: null } : m.portal.actual ? { viewer: v, portal: m.portal.actual } : null),
}))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ guardarResultadoDeExamen: m.guardarResultadoDeExamen }))
vi.mock('@/lib/como-te-fue-portal-server', () => ({ guardarResultadoDelPortal: m.guardarResultadoDelPortal }))

import { POST } from './route'

const post = (body: unknown, id = '7') => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'g1', isGuest: true }
  m.portal.actual = { slug: 'demo', nombre: 'Instituto Demo' }
  m.guardarResultadoDelPortal.mockResolvedValue('ok')
  m.guardarResultadoDeExamen.mockResolvedValue('ok')
})

describe('/api/autodidacta/[id]/como-te-fue · invitado del portal (COM6b)', () => {
  it('el invitado guarda su respuesta sobre su materia del portal, por el camino del portal', async () => {
    const res = await post({ resultado: 'no_rendi' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, guardada: true })
    expect(m.guardarResultadoDelPortal).toHaveBeenCalledWith('g1', 7, 'no_rendi')
    expect(m.guardarResultadoDeExamen).not.toHaveBeenCalled()
  })
  it('una materia que no es del portal (o no es suya) da 401 al invitado y no escribe', async () => {
    m.portal.actual = null
    expect((await post({ resultado: 'aprobe' })).status).toBe(401)
    expect(m.guardarResultadoDelPortal).not.toHaveBeenCalled()
    expect(m.guardarResultadoDeExamen).not.toHaveBeenCalled()
  })
  it('sin sesión da 401', async () => {
    m.viewer.actual = null
    expect((await post({ resultado: 'aprobe' })).status).toBe(401)
  })
  it('una cuenta con una materia ajena sigue dando 404 (camino de cuentas)', async () => {
    m.viewer.actual = { id: 'u1', isGuest: false }
    m.guardarResultadoDeExamen.mockResolvedValue('ajena')
    expect((await post({ resultado: 'aprobe' })).status).toBe(404)
    expect(m.guardarResultadoDelPortal).not.toHaveBeenCalled()
  })
  it('un resultado inválido da 400; sin la 082 o sin mesa terminada, 200 sin guardar', async () => {
    expect((await post({ resultado: 'aprobado' })).status).toBe(400)
    for (const r of ['sin_migracion', 'sin_turno']) {
      m.guardarResultadoDelPortal.mockResolvedValue(r)
      const res = await post({ resultado: 'aprobe' })
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true, guardada: false })
    }
  })
  it('una materia del portal que ya no es suya ("ajena") da 404', async () => {
    m.guardarResultadoDelPortal.mockResolvedValue('ajena')
    expect((await post({ resultado: 'aprobe' })).status).toBe(404)
  })
})
