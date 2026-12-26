import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** CC2 · POST /api/autodidacta/[id]/resultados: solo temas del temario y totales con techo. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({
  units: [] as unknown,
  guardado: [] as unknown[],
  viewer: { id: 'cuenta-1', isGuest: false } as { id: string; isGuest: boolean },
  captura: vi.fn(),
  /** CQ1: las filas de `autodidacta_usos` (la transacción simula el NOT EXISTS por hora firmada). */
  usos: [] as string[],
  transacciones: 0,
  ajena: false,
  /** CQ1-M1: cobros de diagnóstico viejos (filas de `autodidacta_usos`) y diagnósticos ya guardados. */
  cobrosViejos: 0,
  diagnosticosGuardados: 0,
}))
vi.mock('@/lib/auth-session', () => ({ getViewer: async () => m.viewer }))
vi.mock('@/lib/portal-materia-server', () => ({ viewerParaMateriaDe: async (v: unknown) => ({ viewer: v, portal: null }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))
vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    // Una consulta es un objeto con su texto (la transacción los junta) que además se puede esperar (`await sql`…``).
    (strings: TemplateStringsArray, ...valores: unknown[]) => {
      const texto = strings.join('?')
      const ejecutar = () => {
        if (texto.includes('SELECT id FROM teacher_programs')) return m.ajena ? [] : [{ id: 7 }]
        if (texto.includes('INSERT')) {
          m.guardado.push(JSON.parse(String(valores[2])))
          return [{ id: 1 }]
        }
        return [{ units: m.units }]
      }
      return { texto, valores, then: (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve().then(ejecutar).then(ok, ko) }
    },
    {
      transaction: async (consultas: { texto: string; valores: unknown[] }[]) => {
        m.transacciones++
        return consultas.map((c) => {
          if (c.texto.includes('INSERT INTO autodidacta_resultados')) {
            // El INSERT del camino sin cobro: solo si hay más cobros que diagnósticos guardados (el candado lo vuelve atómico).
            if (m.cobrosViejos <= m.diagnosticosGuardados) return []
            m.diagnosticosGuardados++
            m.guardado.push(JSON.parse(String(c.valores[2])))
            return [{ id: 1 }]
          }
          if (!c.texto.includes('INSERT INTO autodidacta_usos')) return []
          const clave = c.valores.join('|')
          if (m.usos.includes(clave)) return []
          m.usos.push(clave)
          return [{ id: m.usos.length }]
        })
      },
    },
  ),
}))

import { POST } from './route'
import { ACEPTA_DIAGNOSTICOS_SIN_COBRO_HASTA } from '@/lib/cobro-del-diagnostico'
import { firmarCobro } from '@/lib/cobro-del-diagnostico-server'
import { TOTAL_MAXIMO_POR_ENVIO, TOTAL_MAXIMO_POR_TEMA } from '@/lib/autodidacta'

const temario = (...temas: string[]) => [{ id: 'u1', name: 'Unidad 1', topics: temas.map((name, i) => ({ id: `t${i}`, name })) }]
const pedir = (porTema: unknown[], tipo = 'practica') =>
  POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ tipo, porTema }) }), { params: Promise.resolve({ id: '7' }) })

beforeEach(() => {
  m.usos.length = 0
  m.transacciones = 0
  m.ajena = false
  m.cobrosViejos = 0
  m.diagnosticosGuardados = 0
  m.guardado.length = 0
  m.captura.mockClear()
  m.viewer = { id: 'cuenta-1', isGuest: false }
  m.units = temario('Fracciones', 'Ecuaciones de primer grado')
})

describe('CC2 · resultados de «Me preparo solo»', () => {
  it('descarta el tema ajeno y guarda el resto', async () => {
    const res = await pedir([{ tema: 'Fracciones', correctas: 2, total: 3 }, { tema: 'Tema inventado', correctas: 5, total: 5 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Fracciones', correctas: 2, total: 3 }]])
    expect(m.captura).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(m.captura.mock.calls)).not.toContain('Tema inventado')
  })

  it('las tildes y las mayúsculas pasan', async () => {
    const res = await pedir([{ tema: 'ECUACIONES  de primér grado', correctas: 1, total: 2 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toHaveLength(1)
  })

  it('un total de 10^6 da 400 y no guarda', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 1_000_000 }])).status).toBe(400)
    expect(m.guardado).toHaveLength(0)
  })

  it('el techo por tema suma los renglones repetidos y el del envío suma todos', async () => {
    const mitad = TOTAL_MAXIMO_POR_TEMA / 2 + 1
    expect((await pedir([{ tema: 'Fracciones', correctas: 0, total: mitad }, { tema: 'fracciones', correctas: 0, total: mitad }])).status).toBe(400)
    expect(TOTAL_MAXIMO_POR_ENVIO).toBeGreaterThanOrEqual(TOTAL_MAXIMO_POR_TEMA)
  })

  it('todo ajeno NO da 400: se guarda la fila con por_tema vacío (los contadores avanzan)', async () => {
    expect((await pedir([{ tema: 'Otra cosa', correctas: 1, total: 2 }])).status).toBe(200)
    expect(m.guardado).toEqual([[]])
  })

  it('un tema de la IA con puntuación distinta se lleva al del temario', async () => {
    const res = await pedir([{ tema: 'Ecuaciones de primer grado (lineales).', correctas: 1, total: 2 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Ecuaciones de primer grado', correctas: 1, total: 2 }]])
  })

  it('un nombre que no se puede anclar en un pedido de varios temas nunca da 400', async () => {
    const res = await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }, { tema: 'Geometría del espacio', correctas: 1, total: 1 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Fracciones', correctas: 1, total: 2 }]])
  })

  it('con un solo tema en el temario, todo va a ese tema', async () => {
    m.units = temario('Fracciones')
    const res = await pedir([{ tema: 'Algo que dijo la IA', correctas: 1, total: 2 }])
    expect(res.status).toBe(200)
    expect(m.guardado).toEqual([[{ tema: 'Fracciones', correctas: 1, total: 2 }]])
  })

  it('el aviso a Sentry lleva el conteo en el contexto y la operación fija', async () => {
    await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }, { tema: 'Ajeno', correctas: 1, total: 1 }])
    expect(m.captura.mock.calls[0][1]).toMatchObject({ operation: 'descartados', detalle: { descartados: 1 } })
  })

  it('un TP con 2 por consigna pasa (4 consignas en un tema = 8)', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 8, total: 8 }])).status).toBe(200)
  })

  it('un simulacro de 40 preguntas en un solo tema pasa', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 30, total: 40 }], 'simulacro')).status).toBe(200)
  })

  it('las mismas reglas valen para un invitado', async () => {
    m.viewer = { id: 'inv-1', isGuest: true }
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 1_000_000 }])).status).toBe(400)
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }])).status).toBe(200)
  })

  it('una materia sin temario no rompe: guarda la fila con por_tema vacío', async () => {
    m.units = []
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }])).status).toBe(200)
    expect(m.guardado).toEqual([[]])
  })
})

/** CQ1 (D2) · El diagnóstico se cobra al guardarlo si no se cobró antes, y no se guarda sin cobro. */
describe('CQ1 · resultados de un diagnóstico', () => {
  const diagnostico = (cobro: unknown, id = '7') =>
    POST(
      new Request('http://localhost/x', {
        method: 'POST',
        body: JSON.stringify({ tipo: 'diagnostico', porTema: [{ tema: 'Fracciones', correctas: 1, total: 2 }], ...(cobro === undefined ? {} : { cobro }) }),
      }),
      { params: Promise.resolve({ id }) },
    )

  it('sin cobro: 400 y no guarda ni cobra', async () => {
    expect((await diagnostico(undefined)).status).toBe(400)
    expect(m.guardado).toHaveLength(0)
    expect(m.usos).toHaveLength(0)
  })

  it('con un cobro de otro usuario, de otra materia, con un byte cambiado o vencido: 400, sin guardar ni cobrar', async () => {
    const mio = await firmarCobro('cuenta-1', 7)
    const deOtro = await firmarCobro('cuenta-2', 7)
    const deOtraMateria = await firmarCobro('cuenta-1', 8)
    const vencido = await firmarCobro('cuenta-1', 7, Date.now() - 9 * 24 * 3600_000)
    const alterado = { ...mio, firma: mio.firma.slice(0, -1) + (mio.firma.endsWith('A') ? 'B' : 'A') }
    for (const cobro of [deOtro, deOtraMateria, vencido, alterado, { emitidoEn: mio.emitidoEn + 1, firma: mio.firma }, 'x', null]) {
      expect((await diagnostico(cobro)).status).toBe(400)
    }
    expect(m.guardado).toHaveLength(0)
    expect(m.usos).toHaveLength(0)
  })

  it('con un cobro válido y sin /uso previo: cobra 1 y guarda', async () => {
    const res = await diagnostico(await firmarCobro('cuenta-1', 7))
    expect(res.status).toBe(200)
    expect(m.usos).toHaveLength(1)
    expect(m.guardado).toHaveLength(1)
  })

  it('con el mismo cobro dos veces (reintento o /uso antes): una sola fila', async () => {
    const cobro = await firmarCobro('cuenta-1', 7)
    expect((await diagnostico(cobro)).status).toBe(200)
    expect((await diagnostico(cobro)).status).toBe(200)
    expect(m.usos).toHaveLength(1)
  })

  it('una materia ajena: 404 y 0 escrituras', async () => {
    m.ajena = true
    expect((await diagnostico(await firmarCobro('cuenta-1', 7))).status).toBe(404)
    expect(m.usos).toHaveLength(0)
    expect(m.guardado).toHaveLength(0)
    expect(m.transacciones).toBe(0)
  })

  it('práctica y simulacro no piden cobro y no cobran', async () => {
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }], 'practica')).status).toBe(200)
    expect((await pedir([{ tema: 'Fracciones', correctas: 1, total: 2 }], 'simulacro')).status).toBe(200)
    expect(m.usos).toHaveLength(0)
    expect(m.transacciones).toBe(0)
  })
})

/** CQ1-M1 · Diagnósticos empezados antes de publicar: sin `cobro`, se aceptan solo con un cobro viejo sin consumir. */
describe('CQ1-M1 · diagnóstico sin cobro (generado con la versión anterior)', () => {
  const sinCobro = () =>
    POST(
      new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ tipo: 'diagnostico', porTema: [{ tema: 'Fracciones', correctas: 1, total: 2 }] }) }),
      { params: Promise.resolve({ id: '7' }) },
    )
  // L8-4: la excepción vence el 1/1/2027. Los casos corren con el reloj fijo antes de esa fecha; el que mira el vencimiento pone el suyo.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(ACEPTA_DIAGNOSTICOS_SIN_COBRO_HASTA - 24 * 60 * 60 * 1000)
  })
  afterEach(() => vi.useRealTimers())

  it('con un cobro viejo sin consumir, guarda y no cobra de nuevo', async () => {
    m.cobrosViejos = 1
    expect((await sinCobro()).status).toBe(200)
    expect(m.guardado).toHaveLength(1)
    expect(m.usos).toHaveLength(0)
  })

  it('sin cobro viejo: 400 y no guarda', async () => {
    expect((await sinCobro()).status).toBe(400)
    expect(m.guardado).toHaveLength(0)
  })

  it('con los cobros viejos ya consumidos: 400', async () => {
    m.cobrosViejos = 2
    m.diagnosticosGuardados = 2
    expect((await sinCobro()).status).toBe(400)
    expect(m.guardado).toHaveLength(0)
  })

  it('pasada la fecha de vencimiento: 400 aunque haya un cobro viejo', async () => {
    m.cobrosViejos = 1
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(ACEPTA_DIAGNOSTICOS_SIN_COBRO_HASTA + 1)
    expect((await sinCobro()).status).toBe(400)
    expect(m.guardado).toHaveLength(0)
  })

  it('un cobro presente pero inválido sigue dando 400 aunque haya un cobro viejo', async () => {
    m.cobrosViejos = 1
    const res = await POST(
      new Request('http://localhost/x', { method: 'POST', body: JSON.stringify({ tipo: 'diagnostico', porTema: [{ tema: 'Fracciones', correctas: 1, total: 2 }], cobro: { emitidoEn: 1, firma: 'x' } }) }),
      { params: Promise.resolve({ id: '7' }) },
    )
    expect(res.status).toBe(400)
    expect(m.guardado).toHaveLength(0)
  })

  it('dos guardados en paralelo con un solo cobro viejo dejan uno solo', async () => {
    m.cobrosViejos = 1
    const [a, b] = await Promise.all([sinCobro(), sinCobro()])
    expect([a.status, b.status].sort()).toEqual([200, 400])
    expect(m.guardado).toHaveLength(1)
  })
})
