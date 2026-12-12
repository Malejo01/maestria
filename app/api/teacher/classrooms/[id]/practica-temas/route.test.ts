import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, getOwnedClassroom, temasDeLaPracticaDelGrupo, fijarTemasAbiertos } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  temasDeLaPracticaDelGrupo: vi.fn(),
  fijarTemasAbiertos: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/practica-temas-server', () => ({ temasDeLaPracticaDelGrupo, fijarTemasAbiertos }))

import { GET, PATCH } from './route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const patch = (cuerpo: unknown) => new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) })
const unidades = [{ id: 'u1', name: 'Números', topics: [{ id: 't1', name: 'Suma' }] }]

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc1' })
  getOwnedClassroom.mockResolvedValue({ id: 4 })
  temasDeLaPracticaDelGrupo.mockResolvedValue({ disponible: true, unidades, abiertos: null })
  fijarTemasAbiertos.mockResolvedValue({ ok: true, abiertos: ['t1'] })
})

describe('AK1 · los temas abiertos a la práctica del grupo', () => {
  it('GET devuelve el temario y lo abierto', async () => {
    expect(await (await GET(new Request('http://x'), params('4'))).json()).toEqual({ disponible: true, unidades, abiertos: null })
  })

  it('GET sin ser docente: 403; con un grupo ajeno: 404', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), params('4'))).status).toBe(403)
    getTeacherViewer.mockResolvedValue({ id: 'doc1' })
    getOwnedClassroom.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), params('4'))).status).toBe(404)
    expect(temasDeLaPracticaDelGrupo).not.toHaveBeenCalled()
  })

  it('GET con la base caída: la opción no aparece y no hay 500', async () => {
    temasDeLaPracticaDelGrupo.mockRejectedValue(new Error('x'))
    const res = await GET(new Request('http://x'), params('4'))
    expect(await res.json()).toEqual({ disponible: false, unidades: [], abiertos: null })
  })

  it('PATCH: el docente fija sus temas (dueño verificado dos veces)', async () => {
    const res = await PATCH(patch({ temas: ['t1'] }), params('4'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ abiertos: ['t1'] })
    expect(getOwnedClassroom).toHaveBeenCalledWith(4, 'doc1')
    expect(fijarTemasAbiertos).toHaveBeenCalledWith(4, 'doc1', ['t1'])
  })

  it('PATCH con null vuelve a todo el temario', async () => {
    fijarTemasAbiertos.mockResolvedValue({ ok: true, abiertos: null })
    const res = await PATCH(patch({ temas: null }), params('4'))
    expect(await res.json()).toEqual({ abiertos: null })
    expect(fijarTemasAbiertos).toHaveBeenCalledWith(4, 'doc1', null)
  })

  it('PATCH de un grupo que no es suyo: 404 y no escribe', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    expect((await PATCH(patch({ temas: ['t1'] }), params('4'))).status).toBe(404)
    expect(fijarTemasAbiertos).not.toHaveBeenCalled()
  })

  it('PATCH de un alumno: 403', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await PATCH(patch({ temas: ['t1'] }), params('4'))).status).toBe(403)
    expect(fijarTemasAbiertos).not.toHaveBeenCalled()
  })

  it('PATCH sin la 056: 409', async () => {
    fijarTemasAbiertos.mockResolvedValue({ ok: false, motivo: 'sin_migracion' })
    expect((await PATCH(patch({ temas: ['t1'] }), params('4'))).status).toBe(409)
  })

  it('PATCH con temas ajenos, vacíos o sin el campo: 400', async () => {
    fijarTemasAbiertos.mockResolvedValue({ ok: false, motivo: 'fuera_del_temario' })
    expect((await PATCH(patch({ temas: ['zzz'] }), params('4'))).status).toBe(400)
    fijarTemasAbiertos.mockResolvedValue({ ok: false, motivo: 'vacio' })
    expect((await PATCH(patch({ temas: [] }), params('4'))).status).toBe(400)
    fijarTemasAbiertos.mockClear()
    expect((await PATCH(patch({}), params('4'))).status).toBe(400)
    expect(fijarTemasAbiertos).not.toHaveBeenCalled()
  })

  it('PATCH con id de grupo inválido: 400', async () => {
    expect((await PATCH(patch({ temas: null }), params('abc'))).status).toBe(400)
  })
})

describe('LS298c · ids que no entran en un int4', () => {
  it.each(['2147483648', '99999999999'])('GET y PATCH con el grupo %s: 400, sin ir a la base', async (id) => {
    expect((await GET(new Request('http://x'), params(id))).status).toBe(400)
    expect((await PATCH(patch({ temas: null }), params(id))).status).toBe(400)
    expect(getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('el id más grande que existe (2147483647) sigue llegando a la consulta', async () => {
    await GET(new Request('http://x'), params('2147483647'))
    expect(getOwnedClassroom).toHaveBeenCalledWith(2147483647, 'doc1')
  })
})
