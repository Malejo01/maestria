/** ux63-a · La revancha llega sin materia: si es de una materia de «Me preparo solo» sin cupo, el servidor la frena. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ generateQuiz: vi.fn(), guardAiCall: vi.fn(), accesoParaGenerar: vi.fn(), registrarUso: vi.fn(), simulacrosDeHoy: vi.fn(), sql: vi.fn() }))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: h.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureAiSchemaFailure: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: h.sql }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(async () => ({ id: 'u1', role: 'ALUMNO', isGuest: false, email: 'a@b.c' })) }))
vi.mock('@/lib/planes-server', () => ({ bloqueoParaGenerar: vi.fn(async () => null) }))
vi.mock('@/lib/fichas-server', () => ({ perfilSinRomper: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ accesoParaGenerar: h.accesoParaGenerar, registrarUso: h.registrarUso, simulacrosDeHoy: h.simulacrosDeHoy }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: vi.fn(async () => null), grupoDeLaMateriaDelPortal: vi.fn() }))
vi.mock('@/lib/cobro-del-diagnostico-server', () => ({ firmarCobro: vi.fn() }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: vi.fn(async () => false), materiaParaElBanco: vi.fn(), preguntasDelTema: vi.fn(), servidasDe: vi.fn(), marcarServidas: vi.fn(), sumarAlBanco: vi.fn() }))
vi.mock('@/lib/quiz-generation', async (original) => ({ ...(await original<typeof import('@/lib/quiz-generation')>()), generateQuiz: h.generateQuiz }))

import { TIPOS_SIN_PASE } from '@/lib/autodidacta'
import { AUTODIDACTA } from '@/lib/textos'
import { POST } from './route'

const pedir = (topics = [{ id: 't1', name: 'Célula' }]) =>
  POST(new Request('http://localhost/api/generate-quiz', { method: 'POST', body: JSON.stringify({ subject: 'Biología', topics, mode: 'mixto', questionCount: 10, nivel: 'Superior' }) }))

const acceso = (practica: number | null) => ({ personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: null, practica, simulacro: null } } })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'log').mockImplementation(() => {})
  h.sql.mockImplementation(async (s: TemplateStringsArray) => (s.join('?').includes('/* materia-de-la-revancha */') ? [{ id: 57, units: [{ id: 'u1', topics: [{ id: 't1', name: 'Célula' }] }] }] : []))
  h.accesoParaGenerar.mockResolvedValue(acceso(0))
  h.guardAiCall.mockResolvedValue({ ok: true, viewer: { role: 'ALUMNO' }, finish: vi.fn(), fail: vi.fn() })
  h.generateQuiz.mockResolvedValue({ ok: true, questions: [] })
})
afterEach(() => vi.restoreAllMocks())

describe('ux63-a · la revancha sin materia', () => {
  it('de una materia propia sin cupo: 402 y nada a la IA', async () => {
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token')
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
    const res = await pedir()
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ error: AUTODIDACTA.paseNecesario, pase: true })
    vi.unstubAllEnvs()
    expect(h.accesoParaGenerar).toHaveBeenCalledWith('u1', 57)
    expect(h.guardAiCall).not.toHaveBeenCalled()
  })

  it('con el pase sin venderse, el 402 no lo nombra', async () => {
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '')
    const res = await pedir()
    expect(await res.json()).toMatchObject({ error: 'Ya usaste lo gratis de esta materia.', pase: true })
    vi.unstubAllEnvs()
  })

  it('con cupo, o con temas que no son de su materia, se genera como siempre', async () => {
    h.accesoParaGenerar.mockResolvedValue(acceso(1))
    await pedir()
    h.accesoParaGenerar.mockResolvedValue(acceso(0))
    await pedir([{ id: 't1', name: 'Célula' }, { id: 't9', name: 'Otro' }])
    await pedir([{ id: 'curricular', name: 'Célula' }])
    expect(h.generateQuiz).toHaveBeenCalledTimes(3)
  })

  it('con cupo es una práctica de esa materia: sin respuesta corta, al tope de «Me preparo solo» y anotada', async () => {
    h.accesoParaGenerar.mockResolvedValue(acceso(1))
    expect((await pedir()).status).toBe(200)
    expect(h.generateQuiz.mock.calls[0][0].soloTipos).toEqual(TIPOS_SIN_PASE)
    expect(h.guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'autodidacta' }))
    expect(h.registrarUso).toHaveBeenCalledWith('u1', 57, 'practica')
  })

  it('con pase se genera con todos los tipos, y también se anota', async () => {
    h.accesoParaGenerar.mockResolvedValue({ personal: true, ajena: false, acceso: { pase: { hasta: '2027-03-01' }, quedan: { diagnostico: null, practica: null, simulacro: null } } })
    await pedir()
    expect(h.generateQuiz.mock.calls[0][0].soloTipos).toBeUndefined()
    expect(h.registrarUso).toHaveBeenCalledWith('u1', 57, 'practica')
  })

  it('si la lectura falla, se genera', async () => {
    h.sql.mockRejectedValue(new Error('caída'))
    await pedir()
    expect(h.generateQuiz).toHaveBeenCalled()
  })
})
