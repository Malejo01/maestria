import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'alu-1', isGuest: false, displayName: 'Ana' } as { id: string; isGuest: boolean; displayName?: string } | null },
  disponibles: vi.fn(),
  sumarse: vi.fn(),
  reclamar: vi.fn(),
  nombres: vi.fn(),
  cookie: { valor: undefined as string | undefined },
  invitado: { id: null as string | null },
  orden: [] as string[],
  sql: vi.fn(async () => [] as unknown[]),
  tx: vi.fn(async () => [] as unknown[]),
}))
// DC1 (guarda de CZ1): en la pregunta no se escribe nada ni se abre la transacción del traspaso.
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.tx }) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => (m.cookie.valor ? { value: m.cookie.valor } : undefined) }) }))
vi.mock('@/lib/guest-session', () => ({ GUEST_COOKIE_NAME: 'g', verifyGuestToken: async () => m.invitado.id }))
vi.mock('@/lib/reclamar-invitado-server', () => ({ reclamarInvitado: m.reclamar, nombresParaElTraspaso: m.nombres }))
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
  m.nombres.mockResolvedValue({ invitada: 'Ana', vigente: null, cuenta: 'Ana Pérez' }) // por defecto, el mismo nombre: como en CX1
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

describe('POST /api/i/[slug]/cursos · compu compartida (CZ1, C203)', () => {
  const conInvitada = () => {
    m.cookie.valor = 'token'
    m.invitado.id = 'guest_1'
  }
  const otraPersona = { invitada: 'Ana Cz', vigente: null, cuenta: 'Bea Cz' }

  it('nombres distintos y sin respuesta: 409 preguntar_traspaso con el nombre, ANTES de reclamar y de sumarse; la cookie queda', async () => {
    conInvitada()
    m.nombres.mockResolvedValue(otraPersona)
    const r = await post({ token: TOKEN })
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ codigo: expect.stringMatching(/^preguntar_traspaso\.[0-9a-f]{16}$/), nombre: 'Ana Cz', error: 'Ana Cz' })
    expect(m.nombres).toHaveBeenCalledWith('guest_1', 'alu-1')
    expect(m.reclamar).not.toHaveBeenCalled()
    expect(m.sumarse).not.toHaveBeenCalled()
    expect(m.tx).not.toHaveBeenCalled()
    expect(m.sql).not.toHaveBeenCalled()
    expect(r.headers.get('set-cookie')).toBeNull()
  })
  it("con 'no': se suma SIN reclamar y la cookie no se borra", async () => {
    conInvitada()
    m.nombres.mockResolvedValue(otraPersona)
    const r = await post({ token: TOKEN, traspaso: 'no' })
    expect(r.status).toBe(200)
    expect(m.reclamar).not.toHaveBeenCalled()
    expect(m.sumarse).toHaveBeenCalledTimes(1)
    expect((await r.json()).traspaso).toBe(false)
    expect(r.headers.get('set-cookie')).toBeNull()
  })
  it("con 'si': lo de CX1 (reclama antes de sumar, avisa y borra la cookie), sin leer nombres", async () => {
    conInvitada()
    m.nombres.mockResolvedValue(otraPersona)
    const r = await post({ token: TOKEN, traspaso: 'si' })
    expect(m.orden).toEqual(['reclamar', 'sumarse'])
    expect((await r.json()).traspaso).toBe(true)
    expect(r.headers.get('set-cookie')).toMatch(/g=;/)
  })
  it("con 'si' y el traspaso falla: 500 y NO se suma (C184)", async () => {
    conInvitada()
    m.reclamar.mockRejectedValue(new Error('la base se cayó'))
    const r = await post({ token: TOKEN, traspaso: 'si' })
    expect(r.status).toBe(500)
    expect(m.sumarse).not.toHaveBeenCalled()
  })
  it('con nombres que coinciden: todo como en CX1, sin pregunta', async () => {
    conInvitada()
    const r = await post({ token: TOKEN })
    expect(m.orden).toEqual(['reclamar', 'sumarse'])
    expect((await r.json()).traspaso).toBe(true)
  })
  it("un 'traspaso' que no es si ni no: 404 sin consultar", async () => {
    conInvitada()
    expect((await post({ token: TOKEN, traspaso: 'tal vez' })).status).toBe(404)
    expect(m.nombres).not.toHaveBeenCalled()
    expect(m.sumarse).not.toHaveBeenCalled()
  })
  it('sin cookie de invitada no se lee ningún nombre', async () => {
    await post({ token: TOKEN })
    expect(m.nombres).not.toHaveBeenCalled()
  })
})
