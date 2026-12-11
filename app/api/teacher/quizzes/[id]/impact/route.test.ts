import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · a quién le pega editar un cuestionario: sin docente 403; id inválido 400; ajeno = inexistente (404) y no calcula nada; camino feliz. */
const m = vi.hoisted(() => ({ docente: { id: 'docente-1' } as { id: string } | null, propio: [{ '?column?': 1 }] as unknown[], impacto: vi.fn(), consultas: [] as unknown[][] }))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/teacher-quizzes-server', () => ({ getQuizImpact: m.impacto }))
vi.mock('@/lib/db', () => ({
  sql: vi.fn(async (_p: TemplateStringsArray, ...valores: unknown[]) => {
    m.consultas.push(valores)
    return m.propio
  }),
}))

import { GET } from './route'

const pedir = (id: string) => GET(new Request('http://x.test/api'), { params: Promise.resolve({ id }) })

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.propio = [{ '?column?': 1 }]
  m.consultas = []
  m.impacto.mockReset().mockResolvedValue({ intentos: 3 })
})

describe('GET /api/teacher/quizzes/[id]/impact', () => {
  it('sin docente: 403 y no consulta', async () => {
    m.docente = null
    expect((await pedir('4')).status).toBe(403)
    expect(m.consultas).toHaveLength(0)
  })
  it.each(['abc', '0', '-2'])('id %s: 400', async (id) => {
    expect((await pedir(id)).status).toBe(400)
    expect(m.consultas).toHaveLength(0)
  })
  it('cuestionario ajeno o inexistente: 404 y no calcula el impacto', async () => {
    m.propio = []
    expect((await pedir('4')).status).toBe(404)
    expect(m.impacto).not.toHaveBeenCalled()
  })
  it('camino feliz: chequea que sea de la docente y devuelve el impacto', async () => {
    const res = await pedir('4')
    expect(await res.json()).toEqual({ impact: { intentos: 3 } })
    expect(m.consultas[0]).toEqual([4, 'docente-1'])
    expect(m.impacto).toHaveBeenCalledWith(4)
  })
  it('falla la base: 500', async () => {
    m.impacto.mockRejectedValue(new Error('boom'))
    expect((await pedir('4')).status).toBe(500)
  })
})
