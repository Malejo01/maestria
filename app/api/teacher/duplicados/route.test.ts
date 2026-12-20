import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, duplicadosDeLaDocente, unirMiembros, descartarDuplicado } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  duplicadosDeLaDocente: vi.fn(),
  unirMiembros: vi.fn(),
  descartarDuplicado: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/links-personales-server', () => ({ duplicadosDeLaDocente, unirMiembros, descartarDuplicado }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, POST } from './route'

const post = (cuerpo: unknown) => new Request('http://x/api/teacher/duplicados', { method: 'POST', body: JSON.stringify(cuerpo) })
const valido = { accion: 'unir', classroomId: 4, viejoMemberId: 1, nuevoMemberId: 2 }

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc1' })
  duplicadosDeLaDocente.mockResolvedValue([])
  unirMiembros.mockResolvedValue('ok')
  descartarDuplicado.mockResolvedValue('ok')
})

describe('BS0b2 · /api/teacher/duplicados', () => {
  it('quien no es docente (alumno, invitado, sin sesión): 404 en GET y en POST, sin tocar nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await GET(new Request('http://x/api/teacher/duplicados'))).status).toBe(404)
    expect((await POST(post(valido))).status).toBe(404)
    expect(unirMiembros).not.toHaveBeenCalled()
    expect(descartarDuplicado).not.toHaveBeenCalled()
  })

  it('otra docente (el grupo no es suyo): el mismo 404 en unir y en «son dos personas»', async () => {
    unirMiembros.mockResolvedValue('no_encontrado')
    descartarDuplicado.mockResolvedValue('no_encontrado')
    expect((await POST(post(valido))).status).toBe(404)
    expect((await POST(post({ ...valido, accion: 'separar' }))).status).toBe(404)
  })

  it('la dueña une: llama con su id, no con uno del cuerpo', async () => {
    const res = await POST(post({ ...valido, docenteId: 'otra' }))
    expect(res.status).toBe(200)
    expect(unirMiembros).toHaveBeenCalledWith('doc1', 4, 1, 2)
  })

  it('«Son dos personas» descarta el par', async () => {
    expect((await POST(post({ ...valido, accion: 'separar' }))).status).toBe(200)
    expect(descartarDuplicado).toHaveBeenCalledWith('doc1', 4, 1, 2)
    expect(unirMiembros).not.toHaveBeenCalled()
  })

  it('un pedido mal hecho es 400', async () => {
    expect((await POST(post({ ...valido, accion: 'borrar' }))).status).toBe(400)
    expect((await POST(post({ ...valido, nuevoMemberId: 'x' }))).status).toBe(400)
  })

  it('GET lista los pares de la docente (de un grupo con ?classroomId=)', async () => {
    duplicadosDeLaDocente.mockResolvedValue([{ classroomId: 4 }])
    const res = await GET(new Request('http://x/api/teacher/duplicados?classroomId=4'))
    expect(await res.json()).toEqual({ duplicados: [{ classroomId: 4 }] })
    expect(duplicadosDeLaDocente).toHaveBeenCalledWith('doc1', 4)
  })
})
