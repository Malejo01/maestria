import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS499 · GET /api/teacher/grupos/[id]/reportes: los reportes de un grupo se piden siempre con el id de la docente. */
const { getTeacherViewer, reportesDelGrupo, captureRouteFailure } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  reportesDelGrupo: vi.fn(),
  captureRouteFailure: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/reportes-server', () => ({ reportesDelGrupo }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { GET } from './route'

const params = (id: string) => ({ params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  reportesDelGrupo.mockResolvedValue([{ id: 1, mensaje: 'no se entiende' }])
})

describe('LS499 · GET /api/teacher/grupos/[id]/reportes', () => {
  it('sin ser docente: 403 y no se lee nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await GET(new Request('http://x'), params('4'))).status).toBe(403)
    expect(reportesDelGrupo).not.toHaveBeenCalled()
  })

  it('un id inválido: 400', async () => {
    for (const id of ['x', '0', '99999999999']) expect((await GET(new Request('http://x'), params(id))).status).toBe(400)
    expect(reportesDelGrupo).not.toHaveBeenCalled()
  })

  it('un grupo de otra docente: 404 sin datos', async () => {
    reportesDelGrupo.mockResolvedValue(null)
    const res = await GET(new Request('http://x'), params('4'))
    expect(res.status).toBe(404)
    expect(JSON.stringify(await res.json())).not.toContain('no se entiende')
    expect(reportesDelGrupo).toHaveBeenCalledWith('doc-1', 4)
  })

  it('camino feliz: los reportes del grupo propio', async () => {
    const res = await GET(new Request('http://x'), params('4'))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ reportes: [{ id: 1, mensaje: 'no se entiende' }] })
  })

  it('la lectura falla: 500 y se informa', async () => {
    reportesDelGrupo.mockRejectedValue(new Error('x'))
    expect((await GET(new Request('http://x'), params('4'))).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
