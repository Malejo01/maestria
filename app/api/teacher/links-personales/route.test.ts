import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTeacherViewer, crearLinkPersonal, revocarLinksPersonales } = vi.hoisted(() => ({
  getTeacherViewer: vi.fn(),
  crearLinkPersonal: vi.fn(),
  revocarLinksPersonales: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer }))
vi.mock('@/lib/links-personales-server', () => ({ crearLinkPersonal, revocarLinksPersonales }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { DELETE, POST } from './route'

const pedido = (metodo: string, cuerpo: unknown) => new Request('http://x/api/teacher/links-personales', { method: metodo, body: JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  getTeacherViewer.mockResolvedValue({ id: 'doc1' })
  crearLinkPersonal.mockResolvedValue({ ok: true, token: 'T'.repeat(43), venceEl: new Date('2027-01-20T00:00:00Z') })
  revocarLinksPersonales.mockResolvedValue(2)
})

describe('BS0b1 · POST /api/teacher/links-personales', () => {
  it('la docente dueña recibe el token una vez y el plazo', async () => {
    const res = await POST(pedido('POST', { classroomId: 4, userId: 'guest_a' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ token: 'T'.repeat(43), dias: 30 })
    expect(crearLinkPersonal).toHaveBeenCalledWith('doc1', 4, 'guest_a')
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('un alumno, un invitado o quien no inició sesión: 404 y no se llama a nada', async () => {
    getTeacherViewer.mockResolvedValue(null)
    expect((await POST(pedido('POST', { classroomId: 4, userId: 'guest_a' }))).status).toBe(404)
    expect((await DELETE(pedido('DELETE', { classroomId: 4, userId: 'guest_a' }))).status).toBe(404)
    expect(crearLinkPersonal).not.toHaveBeenCalled()
    expect(revocarLinksPersonales).not.toHaveBeenCalled()
  })

  it('otra docente, un alumno con Google o sin la 075: el mismo 404', async () => {
    crearLinkPersonal.mockResolvedValue({ ok: false, motivo: 'no_encontrado' })
    expect((await POST(pedido('POST', { classroomId: 4, userId: 'guest_a' }))).status).toBe(404)
    crearLinkPersonal.mockResolvedValue({ ok: false, motivo: 'apagado' })
    expect((await POST(pedido('POST', { classroomId: 4, userId: 'guest_a' }))).status).toBe(404)
  })

  it('un pedido mal hecho es 400', async () => {
    expect((await POST(pedido('POST', { classroomId: 'x', userId: 'guest_a' }))).status).toBe(400)
    expect((await POST(pedido('POST', { classroomId: 4 }))).status).toBe(400)
  })

  it('apagar los links: cuenta los revocados; de otra docente, 404', async () => {
    expect(await (await DELETE(pedido('DELETE', { classroomId: 4, userId: 'guest_a' }))).json()).toEqual({ revocados: 2 })
    revocarLinksPersonales.mockResolvedValue(null)
    expect((await DELETE(pedido('DELETE', { classroomId: 4, userId: 'guest_a' }))).status).toBe(404)
  })
})
