import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'doc-1' } as { id: string } | null },
  disponibles: vi.fn(),
  miInstitucion: vi.fn(),
  crearCurso: vi.fn(),
  cursosDeLaDocente: vi.fn(),
  cursosCerrados: vi.fn(),
  programasParaCurso: vi.fn(),
}))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => m.viewer.actual }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/instituciones-server', () => ({ miInstitucion: m.miInstitucion }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: m.disponibles, crearCurso: m.crearCurso, cursosDeLaDocente: m.cursosDeLaDocente, cursosCerradosDeLaDocente: m.cursosCerrados, programasParaCurso: m.programasParaCurso }))

import { GET, POST } from './route'

const post = (cuerpo: unknown) => POST(new Request('http://x', { method: 'POST', body: JSON.stringify(cuerpo) }))

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'doc-1' }
  m.disponibles.mockResolvedValue(true)
  m.miInstitucion.mockResolvedValue({ id: 1, nombre: 'Instituto Demo', rol: 'docente' })
  m.crearCurso.mockResolvedValue({ ok: true, id: 9, token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T00:00:00.000Z' })
  m.cursosDeLaDocente.mockResolvedValue([])
  m.cursosCerrados.mockResolvedValue([])
  m.programasParaCurso.mockResolvedValue([])
})

describe('/api/teacher/institucion/cursos (BZ2)', () => {
  it('la válvula: sin las llaves o sin la 076, 404 en GET y POST, sin leer nada más', async () => {
    m.disponibles.mockResolvedValue(false)
    expect((await GET()).status).toBe(404)
    expect((await post({ nombre: 'X', programaId: 1 })).status).toBe(404)
    expect(m.miInstitucion).not.toHaveBeenCalled()
    expect(m.crearCurso).not.toHaveBeenCalled()
  })

  it('sin docente: 401', async () => {
    m.viewer.actual = null
    expect((await GET()).status).toBe(401)
    expect((await post({ nombre: 'X', programaId: 1 })).status).toBe(401)
  })

  it('quien no integra un instituto: 404 y no crea', async () => {
    m.miInstitucion.mockResolvedValue(null)
    expect((await post({ nombre: 'X', programaId: 1 })).status).toBe(404)
    expect((await GET()).status).toBe(404)
    expect(m.crearCurso).not.toHaveBeenCalled()
  })

  it('E11: la coordinación lee y crea como una docente, en SU instituto', async () => {
    m.miInstitucion.mockResolvedValue({ id: 3, nombre: 'I', rol: 'coordinacion' })
    expect((await GET()).status).toBe(200)
    expect((await post({ nombre: 'X', programaId: 1 })).status).toBe(200)
    expect(m.crearCurso).toHaveBeenCalledWith('doc-1', 3, 1, 'X')
  })

  it('crea con el instituto de la MEMBRESÍA (nunca del pedido) y devuelve el token una vez', async () => {
    const r = await post({ nombre: 'Análisis I', programaId: 5, institucionId: 77 })
    // un campo de más no entra (.strict): 400
    expect(r.status).toBe(400)
    const ok = await post({ nombre: 'Análisis I', programaId: 5 })
    expect(await ok.json()).toEqual({ id: 9, token: 'T'.repeat(43), slug: 'demo', venceEl: '2027-01-19T00:00:00.000Z' })
    expect(m.crearCurso).toHaveBeenCalledWith('doc-1', 1, 5, 'Análisis I')
  })

  it('IDOR: un programa de otro instituto (o inexistente) es el mismo 404', async () => {
    m.crearCurso.mockResolvedValue({ ok: false, motivo: 'ajeno' })
    const r = await post({ nombre: 'X', programaId: 99 })
    expect(r.status).toBe(404)
    expect(await r.text()).toBe('')
  })

  it('el tope de cursos abiertos: 409 con el texto', async () => {
    m.crearCurso.mockResolvedValue({ ok: false, motivo: 'tope' })
    const r = await post({ nombre: 'X', programaId: 1 })
    expect(r.status).toBe(409)
    expect((await r.json()).error).toMatch(/máximo de 20 cursos/)
  })

  it.each([[{}], [{ nombre: 'X' }], [{ programaId: 1 }], [{ nombre: '', programaId: 1 }], [{ nombre: '   ', programaId: 1 }], [{ nombre: 'X'.repeat(81), programaId: 1 }], [{ nombre: 'X', programaId: '1' }], [{ nombre: 'X', programaId: 1.5 }], [{ nombre: 'X', programaId: -1 }], [{ nombre: 'X', programaId: 3_000_000_000 }], [{ nombre: 5, programaId: 1 }]])('Zod · cuerpo inválido %j: 400', async (c) => {
    expect((await post(c)).status).toBe(400)
    expect(m.crearCurso).not.toHaveBeenCalled()
  })

  it('un cuerpo que no es JSON: 400', async () => {
    expect((await POST(new Request('http://x', { method: 'POST', body: 'no' }))).status).toBe(400)
  })

  it('GET: los cursos y los programas de la docente (solo con su id)', async () => {
    m.cursosDeLaDocente.mockResolvedValue([{ id: 1 }])
    m.programasParaCurso.mockResolvedValue([{ id: 5 }])
    expect(await (await GET()).json()).toEqual({ cursos: [{ id: 1 }], cerrados: [], programas: [{ id: 5 }] })
    expect(m.cursosDeLaDocente).toHaveBeenCalledWith('doc-1')
    expect(m.programasParaCurso).toHaveBeenCalledWith('doc-1')
  })

  it('un error de la base: 500 con texto, sin el cuerpo', async () => {
    m.crearCurso.mockRejectedValue(new Error('boom'))
    const r = await post({ nombre: 'X', programaId: 1 })
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('boom')
  })
})

describe('L37-a · C510: GET trae también los cerrados', () => {
  it('los de quien llama', async () => {
    const cerrado = { id: 2, nombre: 'B', programa: 'P', cerradoEl: '2026-11-01T10:00:00.000Z', motivo: null }
    m.cursosCerrados.mockResolvedValue([cerrado])
    expect(await (await GET()).json()).toEqual({ cursos: [], cerrados: [cerrado], programas: [] })
    expect(m.cursosCerrados).toHaveBeenCalledWith('doc-1')
  })
})
