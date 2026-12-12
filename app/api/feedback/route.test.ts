import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: null as unknown, sql: vi.fn(), guardarReporte: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/reportes-server', () => ({ guardarReporte: m.guardarReporte }))

import { POST } from './route'

const pedir = (cuerpo: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://x', { method: 'POST', headers, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  m.viewer = { id: 'ana', isGuest: false, role: 'ALUMNO' }
  m.sql.mockResolvedValue([{ count: 0 }])
  m.guardarReporte.mockResolvedValue(41)
})

describe('POST /api/feedback', () => {
  it('sin sesión ni cookie de invitado: 401 y no guarda', async () => {
    m.viewer = null
    expect((await pedir({ description: 'Algo anda mal' })).status).toBe(401)
    expect(m.guardarReporte).not.toHaveBeenCalled()
  })

  it.each([
    ['sin descripción', {}],
    ['descripción vacía', { description: '' }],
    ['descripción solo de espacios', { description: '   \n ' }],
    ['descripción que no es texto', { description: 12 }],
    ['cuerpo que no es JSON', 'no-json'],
    ['cuerpo nulo', 'null'],
  ])('%s: 400', async (_n, cuerpo) => {
    expect((await pedir(cuerpo)).status).toBe(400)
    expect(m.guardarReporte).not.toHaveBeenCalled()
  })

  it('camino feliz: devuelve el id y guarda con la identidad del viewer', async () => {
    const r = await pedir({ description: '  No me deja responder  ', pathname: '/aulas', questionType: 'multiple_choice' }, { 'user-agent': 'Navegador/1.0' })
    expect(await r.json()).toEqual({ id: 41 })
    expect(m.guardarReporte).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'ana', isGuest: false, role: 'ALUMNO', description: 'No me deja responder', pathname: '/aulas', questionType: 'multiple_choice', userAgent: 'Navegador/1.0' }),
    )
  })

  it('la identidad sale del viewer, nunca del cuerpo (nadie firma con el id de otro)', async () => {
    await pedir({ description: 'x', userId: 'otra', user_id: 'otra', isGuest: true, role: 'DOCENTE' })
    const guardado = m.guardarReporte.mock.calls[0][0]
    expect(guardado).toMatchObject({ userId: 'ana', isGuest: false, role: 'ALUMNO' })
  })

  it('un invitado también reporta, marcado como invitado', async () => {
    m.viewer = { id: 'invitado-1', isGuest: true, role: 'ALUMNO' }
    await pedir({ description: 'No carga' })
    expect(m.guardarReporte).toHaveBeenCalledWith(expect.objectContaining({ userId: 'invitado-1', isGuest: true }))
  })

  it('los textos se recortan a su tope y un tipo de pregunta inventado se descarta', async () => {
    await pedir({ description: 'd'.repeat(5000), pathname: 'p'.repeat(900), questionType: 'inventado' }, { 'user-agent': 'u'.repeat(900) })
    const g = m.guardarReporte.mock.calls[0][0]
    expect(g.description).toHaveLength(4000)
    expect(g.pathname).toHaveLength(512)
    expect(g.userAgent).toHaveLength(512)
    expect(g.questionType).toBeNull()
  })

  it('10 reportes en la última hora: el siguiente es 429 y no se guarda', async () => {
    m.sql.mockResolvedValue([{ count: 10 }])
    const r = await pedir({ description: 'otro más' })
    expect(r.status).toBe(429)
    expect(m.guardarReporte).not.toHaveBeenCalled()
    m.sql.mockResolvedValue([{ count: 9 }])
    expect((await pedir({ description: 'el décimo' })).status).toBe(200)
  })

  it('una falla de la base: 500 sin el detalle', async () => {
    m.guardarReporte.mockRejectedValue(new Error('relation "feedback_reports" does not exist'))
    const r = await pedir({ description: 'x' })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('feedback_reports')
  })
})
