import { ERRORES_API } from '@/lib/textos'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · revocar el link de un informe para la familia: sin docente 401; id inválido 400; de otra docente o ya revocado = 404 (el mismo); camino feliz con el id de la docente. */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1' } as { id: string } | null, revocar: vi.fn() }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/informe-familia-server', () => ({ revocarLinkDeInforme: m.revocar }))

import { DELETE } from './route'

const borrar = (id: string) => DELETE(new Request('http://x.test/api', { method: 'DELETE' }), { params: Promise.resolve({ id }) })

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.revocar.mockReset().mockResolvedValue(true)
})

describe('DELETE /api/teacher/informes/[id]', () => {
  it('sin docente: 401 y no revoca', async () => {
    m.docente = null
    expect((await borrar('4')).status).toBe(401)
    expect(m.revocar).not.toHaveBeenCalled()
  })
  it.each(['abc', '0', '-1', '1.5'])('id %s: 400', async (id) => {
    expect((await borrar(id)).status).toBe(400)
    expect(m.revocar).not.toHaveBeenCalled()
  })
  it('link de otra docente o ya revocado: 404', async () => {
    m.revocar.mockResolvedValue(false)
    const res = await borrar('4')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBe(ERRORES_API.eseLinkNoEsTuyoO)
  })
  it('camino feliz: revoca con el id de la docente', async () => {
    const res = await borrar('4')
    expect(await res.json()).toEqual({ ok: true })
    expect(m.revocar).toHaveBeenCalledWith('docente-1', 4)
  })
  it('falla la base: 500', async () => {
    m.revocar.mockRejectedValue(new Error('boom'))
    expect((await borrar('4')).status).toBe(500)
  })
})
