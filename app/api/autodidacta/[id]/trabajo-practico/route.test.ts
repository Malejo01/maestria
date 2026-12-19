import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Tanda BI · BI3 — POST /api/autodidacta/[id]/trabajo-practico, con la IA y la base simuladas. */
const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'agus', isGuest: false } as { id: string; isGuest: boolean } | null },
  materia: { actual: null as unknown },
  quedan: { actual: 2 as number | null },
  guardarResultado: vi.fn(async () => true),
  registrarUso: vi.fn(async () => undefined),
  guardAiCall: vi.fn(),
  finish: vi.fn(async () => undefined),
  fail: vi.fn(async () => undefined),
  generarConsignas: vi.fn(),
  corregirRespuestas: vi.fn(),
  delPortal: { actual: null as { slug: string; nombre: string } | null },
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
// BV5: una cuenta pasa siempre; un invitado solo con una materia del portal (`m.delPortal`).
vi.mock('@/lib/portal-materia-server', () => ({
  viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (!v ? null : !v.isGuest ? { viewer: v, portal: null } : m.delPortal.actual ? { viewer: v, portal: m.delPortal.actual } : null),
}))
vi.mock('@/lib/autodidacta-server', () => ({
  leerMateriaPersonal: async () => (m.materia.actual ? { ...(m.materia.actual as object), acceso: { pase: null, quedan: { diagnostico: null, practica: m.quedan.actual, simulacro: 0 } } } : null),
  guardarResultado: m.guardarResultado,
  registrarUso: m.registrarUso,
}))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/trabajo-practico-ia', () => ({ generarConsignas: m.generarConsignas, corregirRespuestas: m.corregirRespuestas }))

import { POST } from './route'
import { firmar } from '@/lib/firma'
import { contenidoFirmado } from '@/lib/trabajo-practico'

const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const pedir = (cuerpo: unknown) => new Request('http://localhost/api/autodidacta/7/trabajo-practico', { method: 'POST', body: JSON.stringify(cuerpo) })
const consigna = (id: string, tema = 'Fracciones') => ({ id, tema, tipo: 'explicar' as const, enunciado: 'Explicá por qué dos fracciones pueden ser equivalentes.', guia: 'g', criterios: ['Explica la idea', 'Da un ejemplo'] })
const texto = 'Dos fracciones son equivalentes cuando representan la misma cantidad, como 1/2 y 2/4.'

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'agus', isGuest: false }
  m.quedan.actual = 2
  m.delPortal.actual = null
  m.materia.actual = { id: 7, nombre: 'Didáctica de la Matemática', area: 'educacion', unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }, { id: 't2', name: 'Proporcionalidad' }] }] }
  m.guardAiCall.mockResolvedValue({ ok: true, finish: m.finish, fail: m.fail, alRespaldo: undefined })
  m.generarConsignas.mockResolvedValue([consigna('c1'), consigna('c2', 'Proporcionalidad')])
  m.corregirRespuestas.mockResolvedValue([
    { consignaId: 'c1', tema: 'Fracciones', nivel: 'logrado', bien: 'b', falto: 'f', sugerencia: 's' },
    { consignaId: 'c2', tema: 'Proporcionalidad', nivel: 'en_proceso', bien: 'b', falto: 'f', sugerencia: 's' },
  ])
})

describe('BV5 · el invitado del portal', () => {
  it('genera sin práctica gratis que descontar (sin 402), con el tope autodidacta', async () => {
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    m.delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    m.quedan.actual = 0
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect(res.status).toBe(200)
    expect(m.guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'autodidacta' }))
    expect(m.registrarUso).toHaveBeenCalledWith('inv-1', 7, 'practica')
  })

  it('una cuenta con 0 prácticas gratis sigue en 402 aunque la materia sea del portal', async () => {
    m.quedan.actual = 0
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect(res.status).toBe(402)
  })

  it('un invitado sin materia del portal (ajena, otra materia o portal apagado): 401 y sin IA', async () => {
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect(res.status).toBe(401)
    expect(m.guardAiCall).not.toHaveBeenCalled()
  })
})

describe('generar', () => {
  it('devuelve las consignas, usa el tope «autodidacta» y cuenta una práctica', async () => {
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect(res.status).toBe(200)
    const j = await res.json()
    expect(j.consignas).toHaveLength(2)
    expect(typeof j.firma).toBe('string')
    expect(typeof j.emitidoEn).toBe('number')
    expect(m.guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'autodidacta', nivel: 'Superior' }))
    expect(m.generarConsignas).toHaveBeenCalledWith(expect.objectContaining({ temas: ['Fracciones'], materia: 'Didáctica de la Matemática', area: 'educacion' }))
    expect(m.registrarUso).toHaveBeenCalledWith('agus', 7, 'practica')
  })
  it('BK2: el tipo de trabajo llega a la IA; uno desconocido es un pedido inválido', async () => {
    await POST(pedir({ accion: 'generar', temas: ['fracciones'], tipoDeTrabajo: 'comentario' }), conId('7'))
    expect(m.generarConsignas).toHaveBeenLastCalledWith(expect.objectContaining({ tipoDeTrabajo: 'comentario' }))
    const llamadas = m.generarConsignas.mock.calls.length
    expect((await POST(pedir({ accion: 'generar', temas: ['fracciones'], tipoDeTrabajo: 'inventado' }), conId('7'))).status).toBe(400)
    expect(m.generarConsignas.mock.calls.length).toBe(llamadas)
  })
  it('sin cuenta o invitado, 401', async () => {
    m.viewer.actual = { id: 'x', isGuest: true }
    expect((await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))).status).toBe(401)
  })
  it('la materia de otro (o inexistente), 403, sin llamar a la IA', async () => {
    m.materia.actual = null
    expect((await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))).status).toBe(403)
    expect(m.guardAiCall).not.toHaveBeenCalled()
  })
  it('sin prácticas gratis ni pase, 402 y no genera', async () => {
    m.quedan.actual = 0
    const res = await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))
    expect(res.status).toBe(402)
    expect((await res.json()).pase).toBe(true)
    expect(m.generarConsignas).not.toHaveBeenCalled()
  })
  it('temas que no son del programa, 400', async () => {
    expect((await POST(pedir({ accion: 'generar', temas: ['Inventado'] }), conId('7'))).status).toBe(400)
  })
  it('si el tope de IA corta, devuelve esa respuesta y no genera ni cuenta', async () => {
    m.guardAiCall.mockResolvedValue({ ok: false, response: Response.json({ error: 'tope' }, { status: 429 }) })
    expect((await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))).status).toBe(429)
    expect(m.generarConsignas).not.toHaveBeenCalled()
    expect(m.registrarUso).not.toHaveBeenCalled()
  })
  it('si la IA no arma consignas, 409 y no cuenta la práctica', async () => {
    m.generarConsignas.mockResolvedValue(null)
    expect((await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))).status).toBe(409)
    expect(m.registrarUso).not.toHaveBeenCalled()
    expect(m.finish).toHaveBeenCalled()
  })
})

describe('corregir', () => {
  const dos = [consigna('c1'), consigna('c2', 'Proporcionalidad')]
  const firmado = async (consignas = dos, emitidoEn = Date.now()) => ({ firma: await firmar(contenidoFirmado('agus', 7, consignas, emitidoEn)), emitidoEn })
  const cuerpo = async (extra: object = {}) => ({
    accion: 'corregir',
    consignas: dos,
    respuestas: [{ consignaId: 'c1', texto }, { consignaId: 'c2', texto }],
    ...(await firmado()),
    ...extra,
  })
  it('corrige, guarda como práctica con el por_tema ponderado y sin nota', async () => {
    const res = await POST(pedir(await cuerpo()), conId('7'))
    expect(res.status).toBe(200)
    const j = await res.json()
    expect(j.correcciones.map((c: { nivel: string }) => c.nivel)).toEqual(['logrado', 'en_proceso'])
    expect(m.guardarResultado).toHaveBeenCalledWith('agus', 7, 'practica', [{ tema: 'Fracciones', correctas: 2, total: 2 }, { tema: 'Proporcionalidad', correctas: 1, total: 2 }], null)
    expect(m.guardAiCall).toHaveBeenCalledWith(expect.objectContaining({ bucket: 'autodidacta', uso: 'ensayo' }))
  })
  it('una respuesta demasiado larga o corta, 400 sin IA', async () => {
    const larga = await POST(pedir(await cuerpo({ respuestas: [{ consignaId: 'c1', texto: 'a'.repeat(6001) }, { consignaId: 'c2', texto }] })), conId('7'))
    expect(larga.status).toBe(400)
    const corta = await POST(pedir(await cuerpo({ respuestas: [{ consignaId: 'c1', texto: 'no sé' }, { consignaId: 'c2', texto }] })), conId('7'))
    expect(corta.status).toBe(400)
    expect(m.corregirRespuestas).not.toHaveBeenCalled()
  })
  it('consignas con un tema que no es del programa, 400', async () => {
    expect((await POST(pedir(await cuerpo({ consignas: [consigna('c1', 'Otro'), consigna('c2')] })), conId('7'))).status).toBe(400)
  })
  it('de otro dueño, 403 y no guarda', async () => {
    m.materia.actual = null
    expect((await POST(pedir(await cuerpo()), conId('7'))).status).toBe(403)
    expect(m.guardarResultado).not.toHaveBeenCalled()
  })
  it('si la corrección no sirve, 502 y no guarda', async () => {
    m.corregirRespuestas.mockResolvedValue(null)
    expect((await POST(pedir(await cuerpo()), conId('7'))).status).toBe(502)
    expect(m.guardarResultado).not.toHaveBeenCalled()
  })
  it('si la IA lanza, 500, cierra la fila como error y no guarda', async () => {
    m.corregirRespuestas.mockRejectedValue(new Error('boom'))
    expect((await POST(pedir(await cuerpo()), conId('7'))).status).toBe(500)
    expect(m.fail).toHaveBeenCalled()
    expect(m.guardarResultado).not.toHaveBeenCalled()
  })
  it('con la firma alterada, una consigna modificada, vencida o de otro alumno: 400 sin IA', async () => {
    const ok = await firmado()
    expect((await POST(pedir(await cuerpo({ firma: ok.firma.slice(0, -2) + 'xx' })), conId('7'))).status).toBe(400)
    expect((await POST(pedir(await cuerpo({ consignas: [{ ...dos[0], enunciado: 'Explicá otra cosa distinta de la que firmamos.' }, dos[1]] })), conId('7'))).status).toBe(400)
    expect((await POST(pedir(await cuerpo(await firmado(dos, Date.now() - 25 * 3600_000))), conId('7'))).status).toBe(400)
    const deOtro = { firma: await firmar(contenidoFirmado('otra', 7, dos, ok.emitidoEn)), emitidoEn: ok.emitidoEn }
    expect((await POST(pedir(await cuerpo(deOtro)), conId('7'))).status).toBe(400)
    const { firma: _f, ...sinFirma } = await cuerpo()
    expect((await POST(pedir(sinFirma), conId('7'))).status).toBe(400)
    expect(m.corregirRespuestas).not.toHaveBeenCalled()
  })
  it('una firma vigente y buena corrige (23 h)', async () => {
    expect((await POST(pedir(await cuerpo(await firmado(dos, Date.now() - 23 * 3600_000))), conId('7'))).status).toBe(200)
  })
  it('si cierra bien y después falla, no marca error un gasto ya cerrado', async () => {
    m.guardarResultado.mockRejectedValueOnce(new Error('db'))
    expect((await POST(pedir(await cuerpo()), conId('7'))).status).toBe(500)
    expect(m.finish).toHaveBeenCalled()
    expect(m.fail).not.toHaveBeenCalled()
  })
  it('un pedido sin acción, 400', async () => {
    expect((await POST(pedir({ accion: 'otra' }), conId('7'))).status).toBe(400)
  })
})
