import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), docente: vi.fn(), propio: vi.fn(), dar: vi.fn(), quitar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: m.docente }))
vi.mock('@/lib/classrooms-server', async (original) => ({ ...(await original<typeof import('@/lib/classrooms-server')>()), getOwnedClassroom: m.propio }))
vi.mock('@/lib/intentos-de-mas-server', () => ({ darOtroIntento: m.dar, quitarPlazos: m.quitar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { DELETE, POST } from './route'

const params = { params: Promise.resolve({ id: '4', assignmentId: '9' }) }
const pedido = (method: string, body: unknown) => new Request('http://x', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset()
  m.docente.mockResolvedValue({ id: 'd1' })
  m.propio.mockResolvedValue({ id: 4 })
  m.sql.mockResolvedValue([{ esta: 1 }])
  m.dar.mockResolvedValue('ok')
})

describe('EQE6.1 · la ruta de «otro intento»', () => {
  for (const [nombre, ruta, method] of [['POST', POST, 'POST'], ['DELETE', DELETE, 'DELETE']] as const) {
    it(`${nombre}: quien no es docente recibe 403, y un curso ajeno 404, sin tocar nada`, async () => {
      m.docente.mockResolvedValueOnce(null)
      expect((await ruta(pedido(method, { userId: 'u1' }), params)).status).toBe(403)
      m.propio.mockResolvedValueOnce(null)
      expect((await ruta(pedido(method, { userId: 'u1' }), params)).status).toBe(404)
      expect(m.dar).not.toHaveBeenCalled()
      expect(m.quitar).not.toHaveBeenCalled()
    })
    it(`${nombre}: sin \`userId\`, 400`, async () => {
      expect((await ruta(pedido(method, {}), params)).status).toBe(400)
    })
  }

  it('avisa cuando ya podía hacerla y cuando falta la fecha', async () => {
    m.dar.mockResolvedValueOnce('no-hace-falta')
    expect(await (await POST(pedido('POST', { userId: 'u1' }), params)).json()).toEqual({ ok: true, yaPodia: true })
    m.dar.mockResolvedValueOnce('falta-hasta')
    const r = await POST(pedido('POST', { userId: 'u1' }), params)
    expect(r.status).toBe(400)
    expect((await r.json()).codigo).toBe('falta-hasta')
  })

  it('una fecha que ya pasó no vale', async () => {
    expect((await POST(pedido('POST', { userId: 'u1', hasta: '2020-01-01T00:00:00Z' }), params)).status).toBe(400)
    expect(m.dar).not.toHaveBeenCalled()
  })

  it('quita el plazo de esa persona; una tarea de otro curso, 404', async () => {
    expect((await DELETE(pedido('DELETE', { userId: 'u1' }), params)).status).toBe(200)
    expect(m.quitar).toHaveBeenCalledWith(9, 'u1')
    m.sql.mockResolvedValueOnce([])
    expect((await DELETE(pedido('DELETE', { userId: 'u1' }), params)).status).toBe(404)
  })
})
