import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  leerPortal: vi.fn(),
  getViewer: vi.fn(),
  crear: vi.fn(),
  registrarOrigen: vi.fn(),
}))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal }))
vi.mock('@/lib/auth-session', () => ({ getViewer: m.getViewer }))
vi.mock('@/lib/portal-entrada-server', () => ({ LARGO_MAXIMO_DEL_NOMBRE_DE_ENTRADA: 80, crearInvitadoDelPortal: m.crear }))
vi.mock('@/lib/origen-server', () => ({ registrarOrigen: m.registrarOrigen }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/guest-session', () => ({
  GUEST_COOKIE_NAME: 'maestria_guest',
  guestCookieOptions: () => ({ path: '/' }),
  newGuestId: () => 'guest_abc',
  signGuestToken: async (id: string) => `${id}.firma`,
}))

import { POST } from './route'

const llamar = (cuerpo: unknown, crudo = false) =>
  POST(new Request('http://x/api/i/instituto-demo/entrar', { method: 'POST', body: crudo ? (cuerpo as string) : JSON.stringify(cuerpo) }), {
    params: Promise.resolve({ slug: 'instituto-demo' }),
  })

beforeEach(() => {
  Object.values(m).forEach((f) => f.mockReset())
  m.leerPortal.mockResolvedValue({ id: 1, slug: 'instituto-demo' })
  m.getViewer.mockResolvedValue(null)
})

describe('POST /api/i/[slug]/entrar', () => {
  it('portal apagado (o instituto que no existe): 404 y no crea nada', async () => {
    m.leerPortal.mockResolvedValue(null)
    const r = await llamar({ nombre: 'Ana' })
    expect(r.status).toBe(404)
    expect(m.crear).not.toHaveBeenCalled()
  })

  it('COM1a · portal apagado: 200 pedidos seguidos no llaman nunca a crearInvitadoDelPortal', async () => {
    m.leerPortal.mockResolvedValue(null)
    for (let i = 0; i < 200; i++) expect((await llamar({ nombre: `Ana ${i}` })).status).toBe(404)
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.registrarOrigen).not.toHaveBeenCalled()
  })

  it('crea un invitado sin grupo, registra el origen y deja la cookie firmada', async () => {
    const r = await llamar({ nombre: '  Ana   Pérez ' })
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ ok: true, nombre: 'Ana Pérez', esInvitado: true, creado: true })
    expect(m.crear).toHaveBeenCalledWith('guest_abc', 'Ana Pérez')
    expect(m.registrarOrigen).toHaveBeenCalledWith('guest_abc')
    expect(r.headers.get('set-cookie')).toContain('maestria_guest=guest_abc.firma')
  })

  it('si ya hay alguien (invitado o cuenta) no crea otro ni toca la cookie', async () => {
    for (const isGuest of [true, false]) {
      m.getViewer.mockResolvedValue({ id: 'u1', isGuest, displayName: 'Beto' })
      const r = await llamar({})
      expect(await r.json()).toMatchObject({ ok: true, nombre: 'Beto', esInvitado: isGuest, creado: false })
      expect(r.headers.get('set-cookie')).toBeNull()
    }
    expect(m.crear).not.toHaveBeenCalled()
  })

  it('nombre vacío, solo espacios o que no es texto: 400 «Escribí tu nombre»', async () => {
    for (const nombre of ['', '   ', 5, null, { a: 1 }, undefined]) {
      const r = await llamar({ nombre })
      expect(r.status).toBe(400)
      expect((await r.json()).needsName).toBe(true)
    }
    expect(m.crear).not.toHaveBeenCalled()
  })

  it('un cuerpo que no es JSON: 400', async () => {
    expect((await llamar('{roto', true)).status).toBe(400)
  })

  it('una falla de la base es 500 sin detalle', async () => {
    m.crear.mockRejectedValue(new Error('connection refused a 10.0.0.1'))
    const r = await llamar({ nombre: 'Ana' })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('10.0.0.1')
  })
})
