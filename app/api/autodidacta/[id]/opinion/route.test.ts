import { beforeEach, describe, expect, it, vi } from 'vitest'

const { viewer, hayEncuestaPendiente, guardarOpinion } = vi.hoisted(() => ({
  viewer: { actual: { id: 'u1', isGuest: false } as { id: string; isGuest: boolean } | null },
  hayEncuestaPendiente: vi.fn(),
  guardarOpinion: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/opiniones-server', () => ({ hayEncuestaPendiente, guardarOpinion }))

import { GET, POST } from './route'

const params = (id = '7') => ({ params: Promise.resolve({ id }) })
const get = (momento = 'segunda_practica') => GET(new Request(`http://x?momento=${momento}`), params())
const post = (body: unknown, id = '7') => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }), params(id))

beforeEach(() => {
  vi.clearAllMocks()
  viewer.actual = { id: 'u1', isGuest: false }
  hayEncuestaPendiente.mockResolvedValue(true)
  guardarOpinion.mockResolvedValue('ok')
})

describe('/api/autodidacta/[id]/opinion (BR4)', () => {
  it('sin sesión o de invitado: 401', async () => {
    viewer.actual = null
    expect((await get()).status).toBe(401)
    viewer.actual = { id: 'g', isGuest: true }
    expect((await post({ momento: 'post_examen', puntaje: 3 })).status).toBe(401)
  })
  it('GET dice si hay encuesta pendiente', async () => {
    expect(await (await get()).json()).toEqual({ pendiente: true })
    expect(hayEncuestaPendiente).toHaveBeenCalledWith('u1', 7, 'segunda_practica')
  })
  it('GET con momento inválido: 400; con materia ajena: 404', async () => {
    expect((await get('nunca')).status).toBe(400)
    hayEncuestaPendiente.mockResolvedValue(null)
    expect((await get()).status).toBe(404)
  })
  it('POST guarda la respuesta', async () => {
    const res = await post({ momento: 'segunda_practica', puntaje: 4, recomendaria: 'si', comentario: 'Más ejemplos' })
    expect(res.status).toBe(200)
    expect(guardarOpinion).toHaveBeenCalledWith('u1', 7, expect.objectContaining({ puntaje: 4, recomendaria: 'si', comentario: 'Más ejemplos', cerrada: false }))
  })
  it('POST registra el cierre sin respuestas', async () => {
    await post({ momento: 'post_examen', cerrada: true })
    expect(guardarOpinion).toHaveBeenCalledWith('u1', 7, expect.objectContaining({ cerrada: true, puntaje: null }))
  })
  it('POST inválido: 400 y no guarda', async () => {
    expect((await post({ momento: 'post_examen', puntaje: 9 })).status).toBe(400)
    expect((await post({ momento: 'post_examen', puntaje: 3, comentario: 'a'.repeat(501) })).status).toBe(400)
    expect(guardarOpinion).not.toHaveBeenCalled()
  })
  it('materia ajena: 404; sin la migración: 409', async () => {
    guardarOpinion.mockResolvedValue('ajena')
    expect((await post({ momento: 'post_examen', puntaje: 3 })).status).toBe(404)
    guardarOpinion.mockResolvedValue('sin_migracion')
    expect((await post({ momento: 'post_examen', puntaje: 3 })).status).toBe(409)
  })
})

describe('/api/autodidacta/[id]/opinion: momento que no corresponde (BR4b)', () => {
  it('un POST de un momento que todavía no llegó: 409', async () => {
    guardarOpinion.mockResolvedValue('no_corresponde')
    expect((await post({ momento: 'post_examen', cerrada: true })).status).toBe(409)
  })
})
