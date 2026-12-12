import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, getOwnedClassroom, practicaDeInvitadosDelGrupo, fijarPracticaDeInvitados } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  practicaDeInvitadosDelGrupo: vi.fn(),
  fijarPracticaDeInvitados: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/practica-invitado-server', () => ({ practicaDeInvitadosDelGrupo, fijarPracticaDeInvitados }))

import { GET, PATCH } from './route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const patch = (cuerpo: unknown) => new Request('http://x', { method: 'PATCH', body: JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc1' })
  getOwnedClassroom.mockResolvedValue({ id: 4 })
  practicaDeInvitadosDelGrupo.mockResolvedValue(true)
  fijarPracticaDeInvitados.mockResolvedValue(true)
})

describe('AG8 · la opción «Práctica de invitados» del grupo', () => {
  it('prendida por defecto: GET dice disponible y activa', async () => {
    const res = await GET(new Request('http://x'), params('4'))
    expect(await res.json()).toEqual({ disponible: true, activa: true })
  })

  it('apagada: GET lo refleja', async () => {
    practicaDeInvitadosDelGrupo.mockResolvedValue(false)
    expect(await (await GET(new Request('http://x'), params('4'))).json()).toEqual({ disponible: true, activa: false })
  })

  it('sin la 055 (la válvula): no disponible, la opción no aparece y la práctica sigue prendida', async () => {
    practicaDeInvitadosDelGrupo.mockResolvedValue(null)
    expect(await (await GET(new Request('http://x'), params('4'))).json()).toEqual({ disponible: false, activa: true })
  })

  it('sin la 055, apagarla no hace nada: 409', async () => {
    fijarPracticaDeInvitados.mockResolvedValue(false)
    const res = await PATCH(patch({ activa: false }), params('4'))
    expect(res.status).toBe(409)
  })

  it('el docente apaga su grupo', async () => {
    const res = await PATCH(patch({ activa: false }), params('4'))
    expect(res.status).toBe(200)
    expect(fijarPracticaDeInvitados).toHaveBeenCalledWith(4, 'doc1', false)
  })

  it('un grupo que no es suyo es 404 y no escribe', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    const res = await PATCH(patch({ activa: false }), params('4'))
    expect(res.status).toBe(404)
    expect(fijarPracticaDeInvitados).not.toHaveBeenCalled()
  })

  it('un cuerpo sin booleano es 400; quien no es docente, 403', async () => {
    expect((await PATCH(patch({ activa: 'no' }), params('4'))).status).toBe(400)
    getTeacherViewer.mockResolvedValue(null)
    expect((await PATCH(patch({ activa: true }), params('4'))).status).toBe(403)
    expect((await GET(new Request('http://x'), params('4'))).status).toBe(403)
    expect(fijarPracticaDeInvitados).not.toHaveBeenCalled()
  })
})

describe('LS298c · ids que no entran en un int4', () => {
  it.each(['2147483648', '99999999999'])('GET y PATCH con el grupo %s: 400, sin ir a la base', async (id) => {
    expect((await GET(new Request('http://x'), params(id))).status).toBe(400)
    expect((await PATCH(patch({ activa: true }), params(id))).status).toBe(400)
    expect(getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('el id más grande que existe (2147483647) sigue llegando a la consulta', async () => {
    await GET(new Request('http://x'), params('2147483647'))
    expect(getOwnedClassroom).toHaveBeenCalledWith(2147483647, 'doc1')
  })
})
