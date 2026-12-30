/** L59 (K1) · Durante el piloto, 2 simulacros por día y por cuenta: el 3.º no llega a la IA. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ generateQuiz: vi.fn(), guardAiCall: vi.fn(), accesoParaGenerar: vi.fn(), registrarUso: vi.fn(), simulacrosDeHoy: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: h.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => ({ id: 'u1', role: 'ALUMNO', isGuest: false, email: 'a@b.c' })) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn(async () => null) }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: h.accesoParaGenerar, registrarUso: h.registrarUso, simulacrosDeHoy: h.simulacrosDeHoy }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: vi.fn(async () => null), grupoDeLaMateriaDelPortal: vi.fn() }))
vi.mock('@/lib/cobro-del-diagnostico-server', () => ({ firmarCobro: vi.fn() }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: vi.fn(async () => false), materiaParaElBanco: vi.fn(), preguntasDelTema: vi.fn(), servidasDe: vi.fn(), marcarServidas: vi.fn(), sumarAlBanco: vi.fn() }))
vi.mock('@/lib/quiz-generation', async (original) => ({ ...(await original<typeof import('@/lib/quiz-generation')>()), generateQuiz: h.generateQuiz }))

import { AUTODIDACTA } from '@/lib/textos'
import { POST } from './route'

const pedir = (autodidactaTipo: string) =>
  POST(
    new Request('http://localhost/api/generate-quiz', {
      method: 'POST',
      body: JSON.stringify({ subject: 'Biología', topics: [{ id: 't1', name: 'Célula' }], mode: 'mixto', questionCount: 10, nivel: 'Superior', teacherProgramId: 57, autodidactaTipo }),
    }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  h.accesoParaGenerar.mockResolvedValue({ personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } })
  h.guardAiCall.mockResolvedValue({ ok: true, viewer: { role: 'ALUMNO' }, finish: vi.fn(), fail: vi.fn() })
  h.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('K1 · tope de simulacros', () => {
  it('con 2 hoy, el 3.º responde el aviso sin pedirle nada a la IA', async () => {
    h.simulacrosDeHoy.mockResolvedValue(2)
    const res = await pedir('simulacro')
    expect(res.status).toBe(429)
    expect((await res.json()).error).toBe(AUTODIDACTA.topeDeSimulacros)
    expect(h.generateQuiz).not.toHaveBeenCalled()
    expect(h.guardAiCall).not.toHaveBeenCalled()
  })
  it('con 1 hoy, se genera', async () => {
    h.simulacrosDeHoy.mockResolvedValue(1)
    await pedir('simulacro')
    expect(h.generateQuiz).toHaveBeenCalled()
  })
  it('una práctica no cuenta ni consulta', async () => {
    await pedir('practica')
    expect(h.simulacrosDeHoy).not.toHaveBeenCalled()
  })
  it('pasado el piloto no hay tope diario', async () => {
    vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2020-01-01')
    h.simulacrosDeHoy.mockResolvedValue(9)
    await pedir('simulacro')
    expect(h.generateQuiz).toHaveBeenCalled()
  })
})
