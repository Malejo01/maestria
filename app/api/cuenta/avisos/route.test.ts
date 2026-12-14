import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: null as unknown, tieneLa054: vi.fn(), leerPreferencias: vi.fn(), guardarPreferencias: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.viewer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/email/preferencias-server', () => ({
  tieneLa054: m.tieneLa054,
  leerPreferencias: m.leerPreferencias,
  guardarPreferencias: m.guardarPreferencias,
}))

import { GET, PATCH } from './route'

const patch = (cuerpo: unknown) => PATCH(new Request('http://x', { method: 'PATCH', body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) }))
const PREFS = { bienvenida: true, semanal: false, practico: true }

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer = { id: 'docente-1', email: 'docente@example.com' }
  m.tieneLa054.mockResolvedValue(true)
  m.leerPreferencias.mockResolvedValue(PREFS)
  m.guardarPreferencias.mockResolvedValue(PREFS)
})

describe('/api/cuenta/avisos', () => {
  it('sin ser docente (sin sesión, alumno o invitado), 401 y no toca nada', async () => {
    m.viewer = null
    expect((await GET()).status).toBe(401)
    expect((await patch({ semanal: false })).status).toBe(401)
    expect(m.leerPreferencias).not.toHaveBeenCalled()
    expect(m.guardarPreferencias).not.toHaveBeenCalled()
  })

  it('GET devuelve las preferencias del docente que mira', async () => {
    const r = await GET()
    expect(await r.json()).toEqual({ disponible: true, preferencias: PREFS })
    expect(m.leerPreferencias).toHaveBeenCalledWith('docente-1')
  })

  it('sin la migración 054: GET dice disponible false; PATCH responde 503', async () => {
    m.tieneLa054.mockResolvedValue(false)
    expect(await (await GET()).json()).toEqual({ disponible: false })
    expect((await patch({ semanal: false })).status).toBe(503)
    expect(m.guardarPreferencias).not.toHaveBeenCalled()
  })

  it('PATCH guarda SIEMPRE a nombre del viewer: el cuerpo no puede traer otro docente', async () => {
    expect((await patch({ semanal: false })).status).toBe(200)
    expect(m.guardarPreferencias).toHaveBeenCalledWith('docente-1', { semanal: false })
    for (const intruso of [{ userId: 'otro' }, { docenteId: 'otro', semanal: true }, { user_id: 'otro' }]) {
      expect((await patch(intruso)).status).toBe(400)
    }
    expect(m.guardarPreferencias).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['un valor que no es booleano', { semanal: 'no' }],
    ['un campo desconocido', { semanal: true, publicidad: true }],
    ['cuerpo que no es JSON', 'no-json'],
    ['cuerpo nulo', 'null'],
    ['una lista', '[]'],
  ])('PATCH con %s: 400', async (_n, cuerpo) => {
    expect((await patch(cuerpo)).status).toBe(400)
    expect(m.guardarPreferencias).not.toHaveBeenCalled()
  })

  it('una falla de la base: 500 sin el detalle', async () => {
    m.leerPreferencias.mockRejectedValue(new Error('timeout en db.interna'))
    const r = await GET()
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('db.interna')
    m.guardarPreferencias.mockRejectedValue(new Error('timeout en db.interna'))
    const p = await patch({ semanal: true })
    expect(p.status).toBe(500)
    expect(JSON.stringify(await p.json())).not.toContain('db.interna')
  })
})
