import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * LS499 · POST /api/feedback/avisos/visto. Marcar un aviso como visto solo toca reportes del propio viewer:
 * la base simulada anota las consultas y se exige que el id de la sesión viaje en el UPDATE.
 */
const { getViewer, consultas, captureRouteFailure, base } = vi.hoisted(() => ({
  getViewer: vi.fn(),
  captureRouteFailure: vi.fn(),
  consultas: [] as { texto: string; valores: unknown[] }[],
  base: { filas: [{ id: 3 }] as { id: number }[], falla: false },
}))

vi.mock('@/lib/auth-session', () => ({ getViewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/db', () => ({
  sql: async (partes: TemplateStringsArray, ...valores: unknown[]) => {
    consultas.push({ texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores })
    if (base.falla) throw new Error('base caída')
    return base.filas
  },
}))

import { POST } from './route'

const pedido = (cuerpo: unknown) => new Request('http://x/api/feedback/avisos/visto', { method: 'POST', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) })

beforeEach(() => {
  vi.clearAllMocks()
  consultas.length = 0
  base.filas = [{ id: 3 }]
  base.falla = false
  getViewer.mockResolvedValue({ id: 'alumna-1', isGuest: false })
})

describe('LS499 · POST /api/feedback/avisos/visto', () => {
  it('sin sesión: 401 y no se consulta nada', async () => {
    getViewer.mockResolvedValue(null)
    expect((await POST(pedido({ ids: [3] }))).status).toBe(401)
    expect(consultas).toEqual([])
  })

  it('un cuerpo ilegible o sin ids válidos: 400 sin tocar la base', async () => {
    for (const cuerpo of ['no es json', {}, { ids: [] }, { ids: ['x', -1, 0] }, { ids: 'uno' }]) {
      expect((await POST(pedido(cuerpo))).status).toBe(400)
    }
    expect(consultas).toEqual([])
  })

  it('camino feliz: marca y devuelve cuántos, con el id de la sesión en el UPDATE', async () => {
    const res = await POST(pedido({ ids: [3, '4', 3] }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ marcados: 1 })
    const escrituras = consultas.filter((q) => /^UPDATE/i.test(q.texto))
    expect(escrituras).toHaveLength(1)
    expect(escrituras[0].valores).toContain('alumna-1')
    expect(escrituras[0].texto).toContain('user_id =')
  })

  it('el reporte de otra persona: el filtro por dueño no lo encuentra y marca 0 (no hay error ni se ve nada ajeno)', async () => {
    base.filas = []
    const res = await POST(pedido({ ids: [999] }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ marcados: 0 })
    expect(consultas.every((q) => q.valores.includes('alumna-1'))).toBe(true)
  })

  it('un invitado marca lo suyo: su id es el de la sesión', async () => {
    getViewer.mockResolvedValue({ id: 'guest-9', isGuest: true })
    await POST(pedido({ ids: [3] }))
    expect(consultas[0].valores).toContain('guest-9')
  })

  it('la base caída: 500 con mensaje y el fallo se informa', async () => {
    base.falla = true
    const res = await POST(pedido({ ids: [3] }))
    expect(res.status).toBe(500)
    expect(captureRouteFailure).toHaveBeenCalledOnce()
  })
})
