import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · PATCH y DELETE /api/teacher/banco/guardadas/[id]: la pregunta del banco se busca siempre con el id de la docente. */
const { getTeacherViewer, editarGuardada, borrarGuardada, tieneLa061, captureRouteFailure } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  editarGuardada: vi.fn(),
  borrarGuardada: vi.fn(),
  tieneLa061: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/banco-guardadas-server', () => ({ editarGuardada, borrarGuardada, tieneLa061 }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { DELETE, PATCH } from './route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })
const patch = (cuerpo: unknown) => new Request('http://x', { method: 'PATCH', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })
const del = () => new Request('http://x', { method: 'DELETE' })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  tieneLa061.mockResolvedValue(true)
  editarGuardada.mockResolvedValue({ ok: true, pregunta: { id: 5 } })
  borrarGuardada.mockResolvedValue(true)
})

describe('LS499 · PATCH /api/teacher/banco/guardadas/[id]', () => {
  it('sin ser docente: 401 y no se toca el banco', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await PATCH(patch({ enunciado: 'x' }), params('5'))).status).toBe(401)
    expect(editarGuardada).not.toHaveBeenCalled()
  })

  it('id inválido, cuerpo ilegible, vacío o con campos de más (como un teacher_id): 400', async () => {
    expect((await PATCH(patch({ enunciado: 'x' }), params('abc'))).status).toBe(400)
    for (const cuerpo of ['no es json', {}, { enunciado: 'x', teacherId: 'otra' }, { enunciado: 'x'.repeat(3000) }]) {
      expect((await PATCH(patch(cuerpo), params('5'))).status).toBe(400)
    }
    expect(editarGuardada).not.toHaveBeenCalled()
  })

  it('sin la migración 061: 503', async () => {
    tieneLa061.mockResolvedValue(false)
    expect((await PATCH(patch({ enunciado: 'x' }), params('5'))).status).toBe(503)
    expect(editarGuardada).not.toHaveBeenCalled()
  })

  it('camino feliz: edita con el id de la docente de la sesión', async () => {
    const res = await PATCH(patch({ enunciado: 'Nuevo' }), params('5'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ pregunta: { id: 5 } })
    expect(editarGuardada).toHaveBeenCalledWith('doc-1', 5, { enunciado: 'Nuevo' })
  })

  it('una pregunta de otra docente (la consulta no la encuentra): 404; repetida: 409; inválida: 400', async () => {
    editarGuardada.mockResolvedValue({ ok: false, motivo: 'no_existe' })
    expect((await PATCH(patch({ enunciado: 'x' }), params('5'))).status).toBe(404)
    editarGuardada.mockResolvedValue({ ok: false, motivo: 'repetida' })
    expect((await PATCH(patch({ enunciado: 'x' }), params('5'))).status).toBe(409)
    editarGuardada.mockResolvedValue({ ok: false, motivo: 'invalida' })
    expect((await PATCH(patch({ enunciado: 'x' }), params('5'))).status).toBe(400)
  })

  it('la base falla: 500 y se informa', async () => {
    editarGuardada.mockRejectedValue(new Error('x'))
    expect((await PATCH(patch({ enunciado: 'x' }), params('5'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})

describe('LS499 · DELETE /api/teacher/banco/guardadas/[id]', () => {
  it('sin ser docente: 401; id inválido: 400; sin la 061: 503', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await DELETE(del(), params('5'))).status).toBe(401)
    getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
    expect((await DELETE(del(), params('0'))).status).toBe(400)
    tieneLa061.mockResolvedValue(false)
    expect((await DELETE(del(), params('5'))).status).toBe(503)
    expect(borrarGuardada).not.toHaveBeenCalled()
  })

  it('camino feliz: borra con el id de la docente', async () => {
    const res = await DELETE(del(), params('5'))
    expect(res.status).toBe(200)
    expect(borrarGuardada).toHaveBeenCalledWith('doc-1', 5)
  })

  it('una pregunta que no es de la docente: 404', async () => {
    borrarGuardada.mockResolvedValue(false)
    expect((await DELETE(del(), params('5'))).status).toBe(404)
  })

  it('la base falla: 500 y se informa', async () => {
    borrarGuardada.mockRejectedValue(new Error('x'))
    expect((await DELETE(del(), params('5'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
