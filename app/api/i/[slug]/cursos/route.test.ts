import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'alu-1', isGuest: false, displayName: 'Ana' } as { id: string; isGuest: boolean; displayName?: string } | null },
  disponibles: vi.fn(),
  sumarse: vi.fn(),
  reclamar: vi.fn(),
  cookie: { valor: undefined as string | undefined },
  invitado: { id: null as string | null },
  orden: [] as string[],
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (m.cookie.valor ? { value: m.cookie.valor } : undefined) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => m.invitado.id }))
vi.mock('@/lib/reclamar-invitado-server', () => ({ reclamarInvitado: m.reclamar }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, sumarse: m.sumarse }))

import { POST } from './route'

const TOKEN = 'a'.repeat(43)
const post = (cuerpo: unknown, slug = 'demo') => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ slug }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'alu-1', isGuest: false, displayName: 'Ana' }
  m.disponibles.mockResolvedValue(true)
  m.cookie.valor = undefined
  m.invitado.id = null
  m.orden.length = 0
  m.reclamar.mockImplementation(async () => {
    m.orden.push('reclamar')
    return { claimed: true, movedAttempts: 2, movedMemberships: 0 }
  })
  m.sumarse.mockImplementation(async () => {
    m.orden.push('sumarse')
    return { ok: true, materiaId: 70, cursoId: 4, curso: 'Análisis I', docente: 'Ana Docente', yaEstaba: false }
  })
})

describe('POST /api/i/[slug]/cursos (BZ2)', () => {
  it('la válvula: sin las llaves o sin la 076, 404 (aun sin sesión)', async () => {
    m.disponibles.mockResolvedValue(false)
    m.viewer.actual = null
    expect((await post({ token: TOKEN })).status).toBe(404)
    expect(m.sumarse).not.toHaveBeenCalled()
  })
  it('sin sesión o un invitado: 401 con «Guardá tu progreso con Google para sumarte», y no se suma', async () => {
    m.viewer.actual = null
    const sin = await post({ token: TOKEN })
    expect(sin.status).toBe(401)
    expect((await sin.json()).error).toBe('Guardá tu progreso con Google para sumarte')
    m.viewer.actual = { id: 'guest_1', isGuest: true }
    expect((await post({ token: TOKEN })).status).toBe(401)
    expect(m.sumarse).not.toHaveBeenCalled()
  })
  it('suma con la cuenta de la sesión; el token y el slug llegan al servidor, el userId nunca del cuerpo', async () => {
    const r = await post({ token: TOKEN })
    expect(await r.json()).toEqual({ ok: true, materiaId: 70, curso: 'Análisis I', docente: 'Ana Docente', yaEstaba: false, traspaso: false })
    expect(m.sumarse).toHaveBeenCalledWith('alu-1', 'demo', TOKEN, false)
    expect((await post({ token: TOKEN, userId: 'otra' })).status).toBe(404)
  })
  it('IDOR: token vencido, renovado, de un curso cerrado o inexistente: el mismo 404 vacío', async () => {
    m.sumarse.mockResolvedValue({ ok: false, motivo: 'invalido' })
    const r = await post({ token: TOKEN })
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('')
  })
  it('la docente en su propio curso y el curso lleno: 409 con texto', async () => {
    m.sumarse.mockResolvedValue({ ok: false, motivo: 'propio' })
    expect((await post({ token: TOKEN })).status).toBe(409)
    m.sumarse.mockResolvedValue({ ok: false, motivo: 'tope' })
    expect((await post({ token: TOKEN })).status).toBe(409)
  })
  it.each([[{}], [{ token: 5 }], [{ token: '' }], [{ token: 'x'.repeat(201) }], [[]]])('Zod · cuerpo inválido %j: 404 sin consultar', async (c) => {
    expect((await post(c)).status).toBe(c instanceof Array ? 400 : 404)
    expect(m.sumarse).not.toHaveBeenCalled()
  })
  it('un cuerpo que no es JSON: 400', async () => {
    expect((await POST(new Request('http://x', { method: 'POST', body: 'no' }), { params: Promise.resolve({ slug: 'demo' }) })).status).toBe(400)
  })
  it('un error: 500 sin el token', async () => {
    m.sumarse.mockRejectedValue(new Error(`falló con ${TOKEN}`))
    const r = await post({ token: TOKEN })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain(TOKEN)
  })

  describe('CX1 · el traspaso del invitado antes de sumarse', () => {
    const conInvitado = () => {
      m.cookie.valor = 'token'
      m.invitado.id = 'guest_1'
    }
    it('con cuenta y la cookie de un invitado: reclama ANTES de sumar, avisa el traspaso y borra la cookie', async () => {
      conInvitado()
      const r = await post({ token: TOKEN })
      expect(m.orden).toEqual(['reclamar', 'sumarse'])
      expect(m.reclamar).toHaveBeenCalledWith('alu-1', 'guest_1', 'Ana')
      expect((await r.json()).traspaso).toBe(true)
      expect(r.headers.get('set-cookie')).toMatch(/g=;/)
    })
    it('un invitado que no tenía nada: traspaso false, y la cookie igual se borra', async () => {
      conInvitado()
      m.reclamar.mockResolvedValue({ claimed: true, movedAttempts: 0, movedMemberships: 0 })
      const r = await post({ token: TOKEN })
      expect((await r.json()).traspaso).toBe(false)
      expect(r.headers.get('set-cookie')).toMatch(/g=;/)
    })
    it('si el traspaso falla: 500, sin token, y NO se suma', async () => {
      conInvitado()
      m.reclamar.mockRejectedValue(new Error(`la base se cayó ${TOKEN}`))
      const r = await post({ token: TOKEN })
      expect(r.status).toBe(500)
      expect(JSON.stringify(await r.json())).not.toContain(TOKEN)
      expect(m.sumarse).not.toHaveBeenCalled()
    })
    it('sin cookie, o con la cookie de la misma cuenta, no reclama', async () => {
      await post({ token: TOKEN })
      m.cookie.valor = 'token'
      m.invitado.id = 'alu-1'
      const r = await post({ token: TOKEN })
      expect(m.reclamar).not.toHaveBeenCalled()
      expect((await r.json()).traspaso).toBe(false)
      expect(m.sumarse).toHaveBeenCalledTimes(2)
    })
    it('token inválido con cookie de invitado: 404 con la cookie borrada y el reclamo hecho', async () => {
      conInvitado()
      m.sumarse.mockResolvedValue({ ok: false, motivo: 'invalido' })
      const r = await post({ token: TOKEN })
      expect(r.status).toBe(404)
      expect(m.reclamar).toHaveBeenCalledTimes(1)
      expect(r.headers.get('set-cookie')).toMatch(/g=;/)
    })
    it('un invitado sigue recibiendo 401 y no reclama', async () => {
      conInvitado()
      m.viewer.actual = { id: 'guest_1', isGuest: true }
      expect((await post({ token: TOKEN })).status).toBe(401)
      expect(m.reclamar).not.toHaveBeenCalled()
    })
  })
})
