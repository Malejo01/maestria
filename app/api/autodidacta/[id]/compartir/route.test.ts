import { beforeEach, describe, expect, it, vi } from 'vitest'

const { viewer, leerConsentimiento, cambiarConsentimiento } = vi.hoisted(() => ({
  viewer: { actual: { id: 'u1', isGuest: false } as { id: string; isGuest: boolean } | null },
  leerConsentimiento: vi.fn(),
  cambiarConsentimiento: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/progreso-compartido-server', () => ({ leerConsentimiento, cambiarConsentimiento }))

import { GET, PUT } from './route'

const params = (id = '7') => ({ params: Promise.resolve({ id }) })
const put = (body: unknown) => PUT(new Request('http://x', { method: 'PUT', body: JSON.stringify(body) }), params())

beforeEach(() => {
  vi.clearAllMocks()
  viewer.actual = { id: 'u1', isGuest: false }
  leerConsentimiento.mockResolvedValue({ deProgramaCompartido: true, vigente: true, compartidoEn: '2026-12-01T10:00:00.000Z', retiradoEn: null })
  cambiarConsentimiento.mockResolvedValue({ vigente: false })
})

describe('/api/autodidacta/[id]/compartir (BR3)', () => {
  it('sin sesión o invitado: 401', async () => {
    viewer.actual = null
    expect((await GET(new Request('http://x'), params())).status).toBe(401)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await put({ compartir: false })).status).toBe(401)
    expect(cambiarConsentimiento).not.toHaveBeenCalled()
  })
  it('GET dice qué se comparte hoy', async () => {
    expect(await (await GET(new Request('http://x'), params())).json()).toEqual({ deProgramaCompartido: true, compartir: true, respondio: true })
    expect(leerConsentimiento).toHaveBeenCalledWith('u1', 7)
  })
  it('BR8 · respondio es false si nunca marcó ni retiró, y true si retiró', async () => {
    leerConsentimiento.mockResolvedValue({ deProgramaCompartido: true, vigente: false, compartidoEn: null, retiradoEn: null })
    expect(await (await GET(new Request('http://x'), params())).json()).toEqual({ deProgramaCompartido: true, compartir: false, respondio: false })
    leerConsentimiento.mockResolvedValue({ deProgramaCompartido: true, vigente: false, compartidoEn: null, retiradoEn: '2026-12-02T10:00:00.000Z' })
    expect((await (await GET(new Request('http://x'), params())).json()).respondio).toBe(true)
  })
  it('materia ajena: 404 en GET y en PUT; solo la dueña la cambia (el id sale de la sesión)', async () => {
    leerConsentimiento.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), params())).status).toBe(404)
    cambiarConsentimiento.mockResolvedValue('ajena')
    expect((await put({ compartir: false })).status).toBe(404)
    expect(cambiarConsentimiento).toHaveBeenCalledWith('u1', 7, false)
  })
  it('retirar devuelve compartir=false', async () => {
    expect(await (await put({ compartir: false })).json()).toEqual({ deProgramaCompartido: true, compartir: false })
  })
  it('pedido inválido: 400; materia propia sin programa: 409; sin la 071: 409', async () => {
    expect((await put({ compartir: 'si' })).status).toBe(400)
    cambiarConsentimiento.mockResolvedValue('sin_programa')
    expect((await put({ compartir: true })).status).toBe(409)
    cambiarConsentimiento.mockResolvedValue('sin_migracion')
    expect((await put({ compartir: true })).status).toBe(409)
  })
})
