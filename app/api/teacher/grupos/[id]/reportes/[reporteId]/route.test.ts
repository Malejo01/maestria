import { beforeEach, describe, expect, it, vi } from 'vitest'

/** EQC13.2 · PATCH «Ya la revisé»: solo la docente dueña del grupo. */
const { getTeacherViewer, marcarRevisadoPorDocente, captureRouteFailure } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  marcarRevisadoPorDocente: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/reportes-server', () => ({ marcarRevisadoPorDocente }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { PATCH } from './route'

const llamar = (id: string, reporteId: string) => PATCH(new Request('http://x', { method: 'PATCH' }), { params: Promise.resolve({ id, reporteId }) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc-1' })
  marcarRevisadoPorDocente.mockResolvedValue('ok')
})

describe('PATCH /api/teacher/grupos/[id]/reportes/[reporteId]', () => {
  it('sin ser docente: 403', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await llamar('4', '9')).status).toBe(403)
    expect(marcarRevisadoPorDocente).not.toHaveBeenCalled()
  })

  it('ids fuera de rango: 400', async () => {
    for (const [a, b] of [['x', '9'], ['4', '0'], ['4', '99999999999'], ['99999999999', '9']]) expect((await llamar(a, b)).status).toBe(400)
    expect(marcarRevisadoPorDocente).not.toHaveBeenCalled()
  })

  it('el de otro grupo: 404', async () => {
    marcarRevisadoPorDocente.mockResolvedValue('no_existe')
    expect((await llamar('4', '9')).status).toBe(404)
    expect(marcarRevisadoPorDocente).toHaveBeenCalledWith('doc-1', 4, 9)
  })

  it('marcado: 200', async () => {
    expect((await llamar('4', '9')).status).toBe(200)
  })

  it('sin la migración: 503; si falla la base: 500', async () => {
    marcarRevisadoPorDocente.mockResolvedValue('sin_migracion')
    expect((await llamar('4', '9')).status).toBe(503)
    marcarRevisadoPorDocente.mockRejectedValue(new Error('x'))
    expect((await llamar('4', '9')).status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
