import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, getOwnedClassroom, leerEnVivo } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  getOwnedClassroom: vi.fn(),
  leerEnVivo: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/classrooms-server', () => ({ getOwnedClassroom }))
vi.mock('@/lib/en-vivo-server', () => ({ leerEnVivo }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET } from './route'

const datos = { tipo: 'tarea', conProgreso: true, preguntas: [{ numero: 1, id: 'q1', enunciado: 'Primera' }], alumnos: [] }
const pedir = (cabeceras: Record<string, string> = {}, id = '4', tarea = '9') =>
  GET(new Request('http://x', { headers: cabeceras }), { params: Promise.resolve({ id, assignmentId: tarea }) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'docente' })
  getOwnedClassroom.mockResolvedValue({ id: 4 })
  leerEnVivo.mockResolvedValue(datos)
})

describe('GET /api/teacher/classrooms/[id]/assignments/[assignmentId]/en-vivo (AO1)', () => {
  it('quien no es docente: 403 y no lee nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await pedir()).status).toBe(403)
    expect(leerEnVivo).not.toHaveBeenCalled()
  })

  it('un docente que no es dueño del grupo: 404 y no lee nada', async () => {
    getOwnedClassroom.mockResolvedValue(null)
    const res = await pedir()
    expect(res.status).toBe(404)
    expect(getOwnedClassroom).toHaveBeenCalledWith(4, 'docente')
    expect(leerEnVivo).not.toHaveBeenCalled()
  })

  it('una tarea que no es de ese grupo: 404', async () => {
    leerEnVivo.mockResolvedValue(null)
    expect((await pedir()).status).toBe(404)
  })

  it('ids que no son números: 404 sin tocar nada', async () => {
    expect((await pedir({}, 'x', '9')).status).toBe(404)
    expect(getOwnedClassroom).not.toHaveBeenCalled()
  })

  it('200 con el cuerpo y un ETag', async () => {
    const res = await pedir()
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(datos)
    expect(res.headers.get('ETag')).toMatch(/^"[\w-]+"$/)
    expect(leerEnVivo).toHaveBeenCalledWith(4, 9)
  })

  it('con If-None-Match igual al ETag: 304 sin cuerpo', async () => {
    const etag = (await pedir()).headers.get('ETag')!
    const res = await pedir({ 'If-None-Match': etag })
    expect(res.status).toBe(304)
    expect(await res.text()).toBe('')
    expect(res.headers.get('ETag')).toBe(etag)
  })

  it('acepta el ETag débil que algunos proxys agregan', async () => {
    const etag = (await pedir()).headers.get('ETag')!
    expect((await pedir({ 'If-None-Match': `W/${etag}` })).status).toBe(304)
  })

  it('si algo cambió, el ETag es otro y vuelve 200', async () => {
    const etag = (await pedir()).headers.get('ETag')!
    leerEnVivo.mockResolvedValue({ ...datos, preguntas: [...datos.preguntas, { numero: 2, id: 'q2', enunciado: 'Segunda' }] })
    const res = await pedir({ 'If-None-Match': etag })
    expect(res.status).toBe(200)
    expect(res.headers.get('ETag')).not.toBe(etag)
  })

  it('si la lectura falla: 500 sin detalles internos', async () => {
    leerEnVivo.mockRejectedValue(new Error('conexión secreta'))
    const res = await pedir()
    expect(res.status).toBe(500)
    expect(JSON.stringify(await res.json())).not.toContain('secreta')
  })
})
