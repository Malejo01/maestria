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
  it('LS263 · un id que no es un entero positivo es 400 y no consulta nada; el userId del cuerpo se ignora', async () => {
    for (const id of ['abc', '0', '-3', '7.5', '', 'NaN']) {
      expect((await post({ momento: 'post_examen', puntaje: 3 }, id)).status).toBe(400)
      expect((await GET(new Request('http://x?momento=post_examen'), params(id))).status).toBe(400)
    }
    expect(guardarOpinion).not.toHaveBeenCalled()
    expect(hayEncuestaPendiente).not.toHaveBeenCalled()
    await post({ momento: 'post_examen', puntaje: 3, userId: 'otra-persona', materiaId: 99 })
    expect(guardarOpinion).toHaveBeenCalledWith('u1', 7, expect.not.objectContaining({ userId: expect.anything() }))
  })
  it('LS263 · tipos raros en el cuerpo: 400 y no guarda', async () => {
    for (const cuerpo of [null, 'texto', [], { momento: 'post_examen', puntaje: '3' }, { momento: 'post_examen', puntaje: 3, comentario: 42 }, { momento: 'post_examen', puntaje: 3, recomendaria: 'si' }, { momento: 'segunda_practica', puntaje: 3, recomendaria: 'quizás' }]) {
      expect((await post(cuerpo)).status).toBe(400)
    }
    expect(guardarOpinion).not.toHaveBeenCalled()
  })
  it('LS263 · una materia ajena responde igual en GET y en POST (404 «no encontrada»)', async () => {
    hayEncuestaPendiente.mockResolvedValue(null)
    guardarOpinion.mockResolvedValue('ajena')
    const g = await get()
    const p = await post({ momento: 'post_examen', puntaje: 3 })
    expect([g.status, p.status]).toEqual([404, 404])
    expect(await g.json()).toEqual(await p.json())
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
