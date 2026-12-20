import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ viewer: { actual: { id: 'alu-1', isGuest: false } as { id: string; isGuest: boolean } | null }, disponibles: vi.fn(), sumarse: vi.fn() }))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, sumarse: m.sumarse }))

import { POST } from './route'

const TOKEN = 'a'.repeat(43)
const post = (cuerpo: unknown, slug = 'demo') => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }), { params: Promise.resolve({ slug }) })

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'alu-1', isGuest: false }
  m.disponibles.mockResolvedValue(true)
  m.sumarse.mockResolvedValue({ ok: true, materiaId: 70, cursoId: 4, curso: 'Análisis I', docente: 'Ana Docente', yaEstaba: false })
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
    expect(await r.json()).toEqual({ ok: true, materiaId: 70, curso: 'Análisis I', docente: 'Ana Docente', yaEstaba: false })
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
})
