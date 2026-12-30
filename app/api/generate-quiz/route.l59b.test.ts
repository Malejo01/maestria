/** L59 (K1) · Durante el piloto, 2 simulacros por día y por cuenta: el 3.º no llega a la IA. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ liberarSimulacro: vi.fn(), generateQuiz: vi.fn(), guardAiCall: vi.fn(), accesoParaGenerar: vi.fn(), registrarUso: vi.fn(), reservarSimulacro: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: h.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => []) }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => ({ id: 'u1', role: 'ALUMNO', isGuest: false, email: 'a@b.c' })) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn(async () => null) }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: h.accesoParaGenerar, registrarUso: h.registrarUso, reservarSimulacro: h.reservarSimulacro, liberarSimulacro: h.liberarSimulacro }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: vi.fn(async () => null), grupoDeLaMateriaDelPortal: vi.fn() }))
vi.mock('@/lib/cobro-del-diagnostico-server', () => ({ firmarCobro: vi.fn() }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: vi.fn(async () => false), materiaParaElBanco: vi.fn(), preguntasDelTema: vi.fn(), servidasDe: vi.fn(), marcarServidas: vi.fn(), sumarAlBanco: vi.fn() }))
vi.mock('@/lib/quiz-generation', async (original) => ({ ...(await original<typeof import('@/lib/quiz-generation')>()), generateQuiz: h.generateQuiz }))

import { AUTODIDACTA } from '@/lib/textos'
import { POST } from './route'

const pedir = (autodidactaTipo: string, headers?: Record<string, string>) =>
  POST(
    new Request('http://localhost/api/generate-quiz', {
      method: 'POST',
      headers,
      body: JSON.stringify({ subject: 'Biología', topics: [{ id: 't1', name: 'Célula' }], mode: 'mixto', questionCount: 10, nivel: 'Superior', teacherProgramId: 57, autodidactaTipo }),
    }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  h.accesoParaGenerar.mockResolvedValue({ personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: null, practica: null, simulacro: null } } })
  h.guardAiCall.mockResolvedValue({ ok: true, viewer: { role: 'ALUMNO' }, finish: vi.fn(), fail: vi.fn() })
  h.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
  h.reservarSimulacro.mockResolvedValue(41)
  h.liberarSimulacro.mockResolvedValue(undefined)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('K1 · tope de simulacros', () => {
  it('si el guard lanza, el cupo reservado vuelve y sale 500', async () => {
    h.guardAiCall.mockRejectedValue(new Error('base caída'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await pedir('simulacro').catch(() => null)
    expect(res?.status ?? 500).toBe(500)
    expect(h.liberarSimulacro).toHaveBeenCalledWith(41)
    expect(h.generateQuiz).not.toHaveBeenCalled()
  })
  it('con 2 hoy, el 3.º responde el aviso sin pedirle nada a la IA', async () => {
    h.reservarSimulacro.mockResolvedValue('tope')
    const res = await pedir('simulacro')
    expect(res.status).toBe(429)
    expect((await res.json()).error).toBe(AUTODIDACTA.topeDeSimulacros)
    expect(h.generateQuiz).not.toHaveBeenCalled()
    expect(h.guardAiCall).not.toHaveBeenCalled()
  })
  it('con 1 hoy, se genera', async () => {
    h.reservarSimulacro.mockResolvedValue(41)
    await pedir('simulacro')
    expect(h.generateQuiz).toHaveBeenCalled()
  })
  it('una práctica no cuenta ni consulta', async () => {
    await pedir('practica')
    expect(h.reservarSimulacro).not.toHaveBeenCalled()
  })
  it('pasado el piloto no hay tope diario', async () => {
    vi.stubEnv('MAESTRIA_PILOTO_GRATIS_HASTA', '2020-01-01')
    
    await pedir('simulacro')
    expect(h.generateQuiz).toHaveBeenCalled()
  })

  // L62 · La carrera: el cupo se toma antes de generar y vuelve si no se entregó nada.
  it('de dos pedidos en paralelo con un solo lugar, uno genera y el otro no toca la IA', async () => {
    let libre = 1
    h.reservarSimulacro.mockImplementation(async () => (libre-- > 0 ? 41 : 'tope'))
    const estados = (await Promise.all([pedir('simulacro'), pedir('simulacro')])).map((r) => r.status)
    expect(estados.sort()).toEqual([200, 429])
    expect(h.generateQuiz).toHaveBeenCalledTimes(1)
    expect(h.guardAiCall).toHaveBeenCalledTimes(1)
  })
  it('entregado, queda la reserva: no se anota dos veces', async () => {
    await pedir('simulacro')
    expect(h.registrarUso).not.toHaveBeenCalled()
    expect(h.liberarSimulacro).not.toHaveBeenCalled()
  })
  it('si el guard corta, el cupo vuelve', async () => {
    h.guardAiCall.mockResolvedValue({ ok: false, response: Response.json({}, { status: 429 }) })
    await pedir('simulacro')
    expect(h.liberarSimulacro).toHaveBeenCalledWith(41)
  })
  it.each([
    ['la IA no devuelve nada útil', () => h.generateQuiz.mockResolvedValue({ ok: false, message: 'no' })],
    ['la IA falla', () => h.generateQuiz.mockRejectedValue(new Error('x'))],
  ])('si %s, el cupo vuelve', async (_, preparar) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    preparar()
    await pedir('simulacro')
    expect(h.liberarSimulacro).toHaveBeenCalledWith(41)
  })
  it.each([
    ['sin ninguna pregunta, el cupo vuelve', false, 1],
    ['con una pregunta entregada, queda contado', true, 0],
  ])('en vivo y con error: %s', async (_, emite, devoluciones) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    h.generateQuiz.mockImplementation(async (_p: unknown, _u: unknown, _o: unknown, opciones: { enVivo: { alPregunta: (x: unknown) => void } }) => {
      if (emite) opciones.enVivo.alPregunta({ id: 'p1', indice: 0, pregunta: {} })
      throw new Error('x')
    })
    const res = await pedir('simulacro', { Accept: 'application/x-ndjson' })
    await res.text()
    expect(h.liberarSimulacro).toHaveBeenCalledTimes(devoluciones)
    expect(h.registrarUso).not.toHaveBeenCalled()
  })
})
