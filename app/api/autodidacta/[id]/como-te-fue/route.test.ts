import { beforeEach, describe, expect, it, vi } from 'vitest'

const { viewer, guardarResultadoDeExamen, captureRouteFailure } = vi.hoisted(() => ({
  viewer: { actual: { id: 'u1', isGuest: false } as { id: string; isGuest: boolean } | null },
  guardarResultadoDeExamen: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
// COM6b: la ruta pasa por viewerParaMateriaDe; sin una materia del portal, un invitado queda afuera (los casos del portal: route.portal.test.ts).
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (v && !v.isGuest ? { viewer: v, portal: null } : null) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ guardarResultadoDeExamen }))

import { POST } from './route'

const params = (id = '7') => ({ params: Promise.resolve({ id }) })
const post = (body: unknown, id = '7') => POST(new Request('http://x', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), params(id))

beforeEach(() => {
  vi.clearAllMocks()
  viewer.actual = { id: 'u1', isGuest: false }
  guardarResultadoDeExamen.mockResolvedValue('ok')
})

describe('/api/autodidacta/[id]/como-te-fue (COM6a)', () => {
  it('guarda la respuesta de la dueña', async () => {
    const res = await post({ resultado: 'no_aprobe' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, guardada: true })
    expect(guardarResultadoDeExamen).toHaveBeenCalledWith('u1', 7, 'no_aprobe')
  })
  it('una materia ajena da 404', async () => {
    guardarResultadoDeExamen.mockResolvedValue('ajena')
    expect((await post({ resultado: 'aprobe' })).status).toBe(404)
  })
  it('un resultado que no es de los tres da 400 y no guarda', async () => {
    expect((await post({ resultado: 'aprobado' })).status).toBe(400)
    expect((await post('no es json')).status).toBe(400)
    expect((await post({ resultado: 'aprobe' }, 'abc')).status).toBe(400)
    expect(guardarResultadoDeExamen).not.toHaveBeenCalled()
  })
  it('sin la 082 responde 200 y dice que no guardó', async () => {
    guardarResultadoDeExamen.mockResolvedValue('sin_migracion')
    const res = await post({ resultado: 'aprobe' })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, guardada: false })
  })
  it('sin sesión o de invitado da 401', async () => {
    viewer.actual = null
    expect((await post({ resultado: 'aprobe' })).status).toBe(401)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await post({ resultado: 'aprobe' })).status).toBe(401)
    expect(guardarResultadoDeExamen).not.toHaveBeenCalled()
  })
  it('un fallo de la base da 500 y se captura sin datos de la persona', async () => {
    guardarResultadoDeExamen.mockRejectedValue(new Error('boom'))
    expect((await post({ resultado: 'aprobe' })).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), { endpoint: '/api/autodidacta/[id]/como-te-fue', operation: 'POST' })
  })
})
