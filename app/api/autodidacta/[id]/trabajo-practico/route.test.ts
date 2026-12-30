import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Tanda BI · BI3 — POST /api/autodidacta/[id]/trabajo-practico, con la IA y la base simuladas. */
const m = vi.hoisted(() => ({
  viewer: { actual: { id: 'agus', isGuest: false } as { id: string; isGuest: boolean } | null },
  materia: { actual: null as unknown },
  quedan: { actual: 2 as number | null },
  // COM5: el básico mensual en el acceso de la materia (con el tope prendido).
  basico: { actual: false },
  guardarResultado: vi.fn(async () => true),
  registrarUso: vi.fn(async () => undefined),
  guardAiCall: vi.fn(),
  finish: vi.fn(async () => undefined),
  fail: vi.fn(async () => undefined),
  generarConsignas: vi.fn(),
  corregirRespuestas: vi.fn(),
  delPortal: { actual: null as { slug: string; nombre: string } | null },
  // CQ3: la tabla `trabajos_entregados` simulada. `sinTabla`: la 078 no corrió (la reserva dice 'sin_tabla').
  entregadas: new Set<string>(),
  sinTabla: { actual: false },
  reservar: vi.fn(),
  liberar: vi.fn(),
  marcar: vi.fn(),
  // CQ3: una fila reservada que otra función todavía está corrigiendo.
  corrigiendo: { actual: false },
  firmaRota: { actual: false },
}))
// C485: firmar de verdad, salvo cuando el test la rompe.
vi.mock('@/lib/firma', async (original) => {
  const real = await original<typeof import('@/lib/firma')>()
  return {
    ...real,
    firmar: async (contenido: string) => {
      if (m.firmaRota.actual) throw new Error('sin secreto')
      return real.firmar(contenido)
    },
  }
})
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer.actual }))
// BV5: una cuenta pasa siempre; un invitado solo con una materia del portal (`m.delPortal`).
vi.mock('@/lib/portal-materia-server', () => ({
  viewerParaMateriaDe: async (v: { isGuest: boolean } | null) => (!v ? null : !v.isGuest ? { viewer: v, portal: null } : m.delPortal.actual ? { viewer: v, portal: m.delPortal.actual } : null),
}))
vi.mock('@/lib/autodidacta-server', () => ({
  leerMateriaPersonal: async () => (m.materia.actual ? { ...(m.materia.actual as object), acceso: { pase: null, quedan: { diagnostico: null, practica: m.quedan.actual, simulacro: 0 }, ...(m.basico.actual ? { basico: { renuevaEl: '2027-02-01', cupo: { diagnostico: 1, practica: 4 } } } : {}) } } : null),
  guardarResultado: m.guardarResultado,
  registrarUso: m.registrarUso,
}))
vi.mock('@/lib/trabajos-entregados-server', () => ({
  reservarEntrega: m.reservar.mockImplementation(async (u: string, p: number, e: number) => {
    if (m.sinTabla.actual) return 'sin_tabla'
    if (m.corrigiendo.actual) return 'corrigiendo'
    const k = `${u}|${p}|${e}`
    if (m.entregadas.has(k)) return 'ya_entregado'
    m.entregadas.add(k)
    return 'reservada'
  }),
  marcarCorregida: m.marcar,
  liberarEntrega: m.liberar.mockImplementation(async (u: string, p: number, e: number) => {
    m.entregadas.delete(`${u}|${p}|${e}`)
  }),
}))
vi.mock('@/lib/ai-guard', () => ({ guardAiCall: m.guardAiCall }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/trabajo-practico-ia', () => ({ generarConsignas: m.generarConsignas, corregirRespuestas: m.corregirRespuestas }))

import { POST } from './route'
import { firmar } from '@/lib/firma'
import { contenidoFirmado } from '@/lib/trabajo-practico'
import { TRABAJO_PRACTICO as T } from '@/lib/textos'

const conId = (id: string) => ({ params: Promise.resolve({ id }) })
const pedir = (cuerpo: unknown) => new Request('http://localhost/api/autodidacta/7/trabajo-practico', { method: 'POST', body: JSON.stringify(cuerpo) })
const consigna = (id: string, tema = 'Fracciones') => ({ id, tema, tipo: 'explicar' as const, enunciado: 'Explicá por qué dos fracciones pueden ser equivalentes.', guia: 'g', criterios: ['Explica la idea', 'Da un ejemplo'] })
const texto = 'Dos fracciones son equivalentes cuando representan la misma cantidad, como 1/2 y 2/4.'

beforeEach(() => {
  vi.clearAllMocks()
  m.viewer.actual = { id: 'agus', isGuest: false }
  m.quedan.actual = 2
  m.basico.actual = false
  m.delPortal.actual = null
  m.entregadas.clear()
  m.sinTabla.actual = false
  m.corrigiendo.actual = false
  m.firmaRota.actual = false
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
    expect(await res.json()).toMatchObject({ pase: true, codigo: 'pase' })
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
    expect((await POST(pedir(await cuerpo(await firmado(dos, Date.now() - (7 * 24 * 3600_000 + 60_000)))), conId('7'))).status).toBe(400)
    const deOtro = { firma: await firmar(contenidoFirmado('otra', 7, dos, ok.emitidoEn)), emitidoEn: ok.emitidoEn }
    expect((await POST(pedir(await cuerpo(deOtro)), conId('7'))).status).toBe(400)
    const { firma: _f, ...sinFirma } = await cuerpo()
    expect((await POST(pedir(sinFirma), conId('7'))).status).toBe(400)
    expect(m.corregirRespuestas).not.toHaveBeenCalled()
  })
  it('una firma vigente y buena corrige (23 h)', async () => {
    expect((await POST(pedir(await cuerpo(await firmado(dos, Date.now() - 23 * 3600_000))), conId('7'))).status).toBe(200)
  })

  describe('CQ3 (D5) · 7 días y revocación al entregar', () => {
    const DIA = 24 * 3600_000
    it('vigencia: 6 días 23 h corrige; 7 días y 1 min da 400 consignasVencidas; del futuro (más de 1 min), 400', async () => {
      expect((await POST(pedir(await cuerpo(await firmado(dos, Date.now() - (6 * DIA + 23 * 3600_000)))), conId('7'))).status).toBe(200)
      const vencida = await POST(pedir(await cuerpo(await firmado(dos, Date.now() - (7 * DIA + 60_000)))), conId('7'))
      expect(vencida.status).toBe(400)
      expect((await vencida.json()).error).toBe(T.consignasVencidas)
      expect((await POST(pedir(await cuerpo(await firmado(dos, Date.now() + 5 * 60_000))), conId('7'))).status).toBe(400)
      expect(m.corregirRespuestas).toHaveBeenCalledTimes(1)
    })
    it('entregar dos veces la misma firma: la segunda da 409 entregado, antes de guardAiCall, y la IA se llama una sola vez', async () => {
      const c = await cuerpo()
      expect((await POST(pedir(c), conId('7'))).status).toBe(200)
      const llamadasAlTope = m.guardAiCall.mock.calls.length
      const segunda = await POST(pedir(c), conId('7'))
      expect(segunda.status).toBe(409)
      expect(await segunda.json()).toMatchObject({ error: T.yaEntregado, entregado: true })
      expect(m.guardAiCall.mock.calls.length).toBe(llamadasAlTope)
      expect(m.corregirRespuestas).toHaveBeenCalledTimes(1)
      expect(m.guardarResultado).toHaveBeenCalledTimes(1)
    })
    it('dos entregas en paralelo de la misma firma: una corrección y un 409', async () => {
      const c = await cuerpo()
      const [a, b] = await Promise.all([POST(pedir(c), conId('7')), POST(pedir(c), conId('7'))])
      expect([a.status, b.status].sort()).toEqual([200, 409])
      expect(m.corregirRespuestas).toHaveBeenCalledTimes(1)
    })
    it('otra firma (otro trabajo) de la misma alumna corrige aparte', async () => {
      const uno = await cuerpo(await firmado(dos, Date.now() - 1000))
      const otro = await cuerpo(await firmado(dos, Date.now() - 2000))
      expect((await POST(pedir(uno), conId('7'))).status).toBe(200)
      expect((await POST(pedir(otro), conId('7'))).status).toBe(200)
      expect(m.corregirRespuestas).toHaveBeenCalledTimes(2)
    })
    it('una corrección que no sirve (502) libera la fila y reintentar corrige', async () => {
      const c = await cuerpo()
      m.corregirRespuestas.mockResolvedValueOnce(null)
      expect((await POST(pedir(c), conId('7'))).status).toBe(502)
      expect(m.liberar).toHaveBeenCalledWith('agus', 7, c.emitidoEn)
      expect(m.entregadas.size).toBe(0)
      expect((await POST(pedir(c), conId('7'))).status).toBe(200)
      expect(m.entregadas.size).toBe(1)
    })
    it('una IA que lanza libera la fila; un tope de IA (429) también, y no gasta', async () => {
      const c = await cuerpo()
      m.corregirRespuestas.mockRejectedValueOnce(new Error('boom'))
      expect((await POST(pedir(c), conId('7'))).status).toBe(500)
      expect(m.entregadas.size).toBe(0)
      m.guardAiCall.mockResolvedValueOnce({ ok: false, response: Response.json({ error: 'tope' }, { status: 429 }) })
      expect((await POST(pedir(c), conId('7'))).status).toBe(429)
      expect(m.entregadas.size).toBe(0)
      expect((await POST(pedir(c), conId('7'))).status).toBe(200)
    })
    it('IA ok y guardarResultado lanza: 200 con las correcciones, la fila queda y se marca corregida', async () => {
      m.guardarResultado.mockRejectedValueOnce(new Error('db'))
      const res = await POST(pedir(await cuerpo()), conId('7'))
      expect(res.status).toBe(200)
      expect(await res.json()).toHaveProperty('correcciones')
      expect(m.liberar).not.toHaveBeenCalled()
      expect(m.entregadas.size).toBe(1)
      expect(m.marcar).toHaveBeenCalledTimes(1)
    })
    it('una fila reservada hace poco da 409 corrigiendo, sin IA', async () => {
      m.corrigiendo.actual = true
      const res = await POST(pedir(await cuerpo()), conId('7'))
      expect(res.status).toBe(409)
      expect(await res.json()).toMatchObject({ error: T.entregaEnCurso, codigo: 'corrigiendo' })
      expect(m.guardAiCall).not.toHaveBeenCalled()
      expect(m.corregirRespuestas).not.toHaveBeenCalled()
      expect(m.liberar).not.toHaveBeenCalled()
    })
    it('una corrección que no sirve no marca corregida', async () => {
      m.corregirRespuestas.mockResolvedValueOnce(null)
      await POST(pedir(await cuerpo()), conId('7'))
      expect(m.marcar).not.toHaveBeenCalled()
    })
    it('una respuesta corta o una firma mala no reservan nada', async () => {
      await POST(pedir(await cuerpo({ respuestas: [{ consignaId: 'c1', texto: 'no sé' }, { consignaId: 'c2', texto }] })), conId('7'))
      await POST(pedir(await cuerpo({ firma: 'mala' })), conId('7'))
      expect(m.reservar).not.toHaveBeenCalled()
    })
    it('la materia ajena da 403 sin leer ni escribir trabajos_entregados', async () => {
      m.materia.actual = null
      expect((await POST(pedir(await cuerpo()), conId('7'))).status).toBe(403)
      expect(m.reservar).not.toHaveBeenCalled()
      expect(m.liberar).not.toHaveBeenCalled()
    })
    it('la firma de otra alumna, de otra materia o con una consigna cambiada sigue dando 400 y no reserva', async () => {
      const ok = await firmado()
      const deOtra = { firma: await firmar(contenidoFirmado('otra', 7, dos, ok.emitidoEn)), emitidoEn: ok.emitidoEn }
      const deOtraMateria = { firma: await firmar(contenidoFirmado('agus', 8, dos, ok.emitidoEn)), emitidoEn: ok.emitidoEn }
      expect((await POST(pedir(await cuerpo(deOtra)), conId('7'))).status).toBe(400)
      expect((await POST(pedir(await cuerpo(deOtraMateria)), conId('7'))).status).toBe(400)
      expect((await POST(pedir(await cuerpo({ consignas: [{ ...dos[0], enunciado: 'Explicá otra cosa distinta de la que firmamos.' }, dos[1]] })), conId('7'))).status).toBe(400)
      expect(m.reservar).not.toHaveBeenCalled()
      expect(m.corregirRespuestas).not.toHaveBeenCalled()
    })
    it('la reserva ata a la alumna y a la materia de la firma (no a otra cosa)', async () => {
      const c = await cuerpo()
      await POST(pedir(c), conId('7'))
      expect(m.reservar).toHaveBeenCalledWith('agus', 7, c.emitidoEn)
    })

    describe('sin la 078 (la válvula)', () => {
      beforeEach(() => {
        m.sinTabla.actual = true
      })
      it('una firma de 25 h da 400 con un texto que no nombra los 7 días y no llama a la IA', async () => {
        const res = await POST(pedir(await cuerpo(await firmado(dos, Date.now() - 25 * 3600_000))), conId('7'))
        expect(res.status).toBe(400)
        const { error } = await res.json()
        expect(error).toBe(T.consignasVencidasSinRegistro)
        expect(error).not.toMatch(/7/)
        expect(m.guardAiCall).not.toHaveBeenCalled()
        expect(m.corregirRespuestas).not.toHaveBeenCalled()
      })
      it('una de 23 h corrige, no se revoca y no hay nada que liberar', async () => {
        const c = await cuerpo(await firmado(dos, Date.now() - 23 * 3600_000))
        expect((await POST(pedir(c), conId('7'))).status).toBe(200)
        expect((await POST(pedir(c), conId('7'))).status).toBe(200)
        expect(m.liberar).not.toHaveBeenCalled()
      })
    })
  })
  it('si cierra bien y después falla, no marca error un gasto ya cerrado', async () => {
    m.guardarResultado.mockRejectedValueOnce(new Error('db'))
    expect((await POST(pedir(await cuerpo()), conId('7'))).status).toBe(200)
    expect(m.finish).toHaveBeenCalled()
    expect(m.fail).not.toHaveBeenCalled()
  })
  it('un pedido sin acción, 400', async () => {
    expect((await POST(pedir({ accion: 'otra' }), conId('7'))).status).toBe(400)
  })
})

describe('COM5 · el trabajo práctico y el tope del básico', () => {
  it('3 · una cuenta con cupo hace el TP aunque el tope esté prendido (para revisar con Mauro)', async () => {
    m.basico.actual = true
    m.quedan.actual = 3
    const res = await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))
    expect(res.status).toBe(200)
    expect(m.registrarUso).toHaveBeenCalledWith('agus', 7, 'practica')
  })
  it('3 · el invitado del portal no hace el TP con el tope prendido: 402 con motivo, sin IA ni uso', async () => {
    m.basico.actual = true
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    m.delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ codigo: 'pase', motivo: 'tope_basico', renuevaEl: '2027-02-01' })
    expect(m.guardAiCall).not.toHaveBeenCalled()
    expect(m.registrarUso).not.toHaveBeenCalled()
  })
  it.each([
    ['con el pase a la venta', '6000', 'El trabajo práctico viene con el pase. Con el pase lo hacés ahora, junto con todo lo demás.'],
    ['sin el pase a la venta, no lo promete', '', 'El trabajo práctico no está entre lo gratis de esta materia.'],
  ])('3 · el 402 del invitado %s', async (_n, precio, texto) => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', precio)
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', precio ? '5491100000000' : '')
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    m.basico.actual = true
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    m.delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect(res.status).toBe(402)
    expect((await res.json()).error).toBe(texto)
    vi.unstubAllEnvs()
  })
  it('L63 · con pases del instituto a la venta (sin el precio del pase de siempre), el 402 del invitado nombra el pase', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '')
    vi.stubEnv('MAESTRIA_WHATSAPP_CONTACTO', '5491100000000')
    m.basico.actual = true
    m.viewer.actual = { id: 'inv-1', isGuest: true }
    m.delPortal.actual = { slug: 'instituto-demo', nombre: 'Instituto Demo' }
    m.materia.actual = { ...(m.materia.actual as object), ofertas: [{ alcance: 'mesa_materia' }] }
    const res = await POST(pedir({ accion: 'generar', temas: ['fracciones'] }), conId('7'))
    expect((await res.json()).error).toBe('El trabajo práctico viene con el pase. Con el pase lo hacés ahora, junto con todo lo demás.')
    vi.unstubAllEnvs()
  })
  it('3 · sin el tope (sin básico en el acceso), el TP pasa como siempre', async () => {
    const res = await POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))
    expect(res.status).toBe(200)
    expect(m.registrarUso).toHaveBeenCalledWith('agus', 7, 'practica')
  })
})

describe('C485 · reintentar el armado no cuenta dos prácticas', () => {
  const generar = () => POST(pedir({ accion: 'generar', temas: ['Fracciones'] }), conId('7'))

  it('un armado que falla (la IA lanza, o no sirve) no cuenta: con el reintento queda una sola', async () => {
    m.generarConsignas.mockRejectedValueOnce(new Error('sin IA')).mockResolvedValueOnce(null)
    expect((await generar()).status).toBe(500)
    expect((await generar()).status).toBe(409)
    expect(m.registrarUso).not.toHaveBeenCalled()
    expect((await generar()).status).toBe(200)
    expect(m.registrarUso).toHaveBeenCalledTimes(1)
  })

  it('si falla la firma, después de armadas, tampoco se cuenta', async () => {
    m.firmaRota.actual = true
    expect((await generar()).status).toBe(500)
    expect(m.registrarUso).not.toHaveBeenCalled()
  })

  it('un 500 al armar dice que no se pudo armar, no que no se pudo corregir', async () => {
    m.firmaRota.actual = true
    const r = await generar()
    expect(r.status).toBe(500)
    expect((await r.json()).error).toBe(T.noSePudoArmar)
  })
})
