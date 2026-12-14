import { beforeEach, describe, expect, it, vi } from 'vitest'

/** LS302b · la IA propone la rúbrica de un ensayo: sin docente 401, consigna corta 400 (sin abrir uso), cupo, camino feliz y fallas de la IA. IA simulada. */
const m = vi.hoisted(() => ({
  docente: { id: 'docente-1' } as { id: string } | null,
  guardOk: true,
  fin: vi.fn(),
  fallo: vi.fn(),
  guard: vi.fn(),
  proponer: vi.fn(),
}))

vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: vi.fn(async () => m.docente) }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guard }))
vi.mock('@/lib/ensayo-ia', () => ({ proponerRubrica: m.proponer }))

import { POST } from './route'

const pedir = (c: unknown) => POST(new Request('http://x.test/api', { method: 'POST', body: typeof c === 'string' ? c : JSON.stringify(c) }))
const CRITERIOS = [{ criterio: 'a' }, { criterio: 'b' }, { criterio: 'c' }]

beforeEach(() => {
  m.docente = { id: 'docente-1' }
  m.guardOk = true
  m.fin.mockReset().mockResolvedValue(undefined)
  m.fallo.mockReset().mockResolvedValue(undefined)
  m.guard.mockReset().mockImplementation(async () =>
    m.guardOk ? { ok: true, finish: m.fin, fail: m.fallo, alRespaldo: undefined } : { ok: false, response: new Response('{}', { status: 429 }) },
  )
  m.proponer.mockReset().mockResolvedValue(CRITERIOS)
})

describe('POST /api/teacher/ensayos/rubrica', () => {
  it('sin docente: 401 sin abrir uso', async () => {
    m.docente = null
    expect((await pedir({ consigna: 'Una consigna bastante larga' })).status).toBe(401)
    expect(m.guard).not.toHaveBeenCalled()
  })

  it.each([['cuerpo roto', 'no es json'], ['sin consigna', {}], ['consigna corta', { consigna: 'corta' }], ['consigna de espacios', { consigna: '            ' }]])(
    '%s: 400 sin abrir uso',
    async (_n, c) => {
      expect((await pedir(c)).status).toBe(400)
      expect(m.guard).not.toHaveBeenCalled()
    },
  )

  it('sin cupo: devuelve la respuesta del guard y no llama al modelo', async () => {
    m.guardOk = false
    expect((await pedir({ consigna: 'Una consigna bastante larga' })).status).toBe(429)
    expect(m.proponer).not.toHaveBeenCalled()
  })

  it('camino feliz: devuelve los criterios, recorta lo que se manda al modelo y cierra el uso', async () => {
    const res = await pedir({ consigna: 'x'.repeat(5000), guia: 'g'.repeat(5000), materia: 'm'.repeat(500) })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ rubrica: CRITERIOS })
    const arg = m.proponer.mock.calls[0][0]
    expect(arg.consigna).toHaveLength(2000)
    expect(arg.guia).toHaveLength(2000)
    expect(arg.materia).toHaveLength(100)
    expect(m.fin).toHaveBeenCalledTimes(1)
  })

  it('la IA devuelve pocos criterios: 502', async () => {
    m.proponer.mockResolvedValue([{ criterio: 'a' }])
    expect((await pedir({ consigna: 'Una consigna bastante larga' })).status).toBe(502)
  })

  it('la IA falla: 500 y la fila de uso queda como fallida', async () => {
    m.proponer.mockRejectedValue(new Error('caída'))
    expect((await pedir({ consigna: 'Una consigna bastante larga' })).status).toBe(500)
    expect(m.fallo).toHaveBeenCalledTimes(1)
  })
})
