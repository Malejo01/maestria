import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** COM3 · El descuento automático del instituto en el resumen y el checkout. Montos y porcentajes inventados (lista 1000, 25 %). */
const { sqlMock, buscarCodigo, reservarUso, liberarUso, registrarUso, materiaDelUsuarioEsDeUnInstitutoActivo } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  buscarCodigo: vi.fn(),
  reservarUso: vi.fn(),
  liberarUso: vi.fn(),
  registrarUso: vi.fn(),
  materiaDelUsuarioEsDeUnInstitutoActivo: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/codigos-descuento-server', () => ({ buscarCodigo, reservarUso, liberarUso, registrarUso }))
vi.mock('@/lib/portal-institucion-server', () => ({ materiaDelUsuarioEsDeUnInstitutoActivo }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPase: vi.fn(async () => true), acreditarPaseHasta: vi.fn(async () => true), materiaParaElPase: vi.fn(async () => null) }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan: vi.fn(), marcarFundadora: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos: vi.fn(), validarCodigoDeReferido: vi.fn(async () => null) }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { iniciarCheckout, resumenDelPago } from './pagos-server'
import { leerPedido } from './pagos'

const codigo = (porcentaje: number) => ({
  codigo: { id: 9, codigo: 'CODIGO-X', porcentaje, aplica: 'pase_alumno', forma: 'pase', meses: null, usosMaximos: 50, usosHechos: 0, venceEl: null, fundadora: false, activo: true, nota: null },
  primerUsoDeLaPersona: null,
})
const PEDIDO = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as const
let inserciones: { q: string; v: unknown[] }[]

beforeEach(() => {
  vi.clearAllMocks()
  inserciones = []
  vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '1000')
  vi.stubEnv('MAESTRIA_DESCUENTO_INSTITUTO_PCT', '25')
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  materiaDelUsuarioEsDeUnInstitutoActivo.mockResolvedValue(true)
  buscarCodigo.mockResolvedValue(null)
  reservarUso.mockResolvedValue('nuevo')
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('INSERT INTO pagos')) {
      inserciones.push({ q, v })
      return [{ id: 77 }]
    }
    return []
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: 'pref-1', init_point: 'https://mp/real' }))))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const pagar = (texto = '', pedido: typeof PEDIDO = PEDIDO) =>
  iniciarCheckout({ userId: 'agus', email: null, pedido, textoDelCodigo: texto, urlBase: 'http://localhost:3000', materia: 'Probabilidad', declaroAdulto: true })
const detalleInsertado = () => JSON.parse(String(inserciones[0].v.find((x) => typeof x === 'string' && x.startsWith('{'))))

describe('COM3 · resumenDelPago', () => {
  it('una materia del instituto: lista 1000, monto 800 y el porcentaje del beneficio', async () => {
    const r = await resumenDelPago('agus', PEDIDO, '', 'Probabilidad')
    expect(r.cobro).toMatchObject({ montoLista: 1000, monto: 800 })
    expect(r.descuentoInstituto).toBe(25)
    expect(materiaDelUsuarioEsDeUnInstitutoActivo).toHaveBeenCalledWith('agus', 57)
  })

  it('una materia que no es del instituto (o con el portal apagado) cobra la lista', async () => {
    materiaDelUsuarioEsDeUnInstitutoActivo.mockResolvedValue(false)
    const r = await resumenDelPago('agus', PEDIDO, '', 'Probabilidad')
    expect(r.cobro).toMatchObject({ montoLista: 1000, monto: 1000 })
    expect(r.descuentoInstituto).toBeNull()
  })

  it('sin la variable no hay descuento y ni siquiera se consulta la base', async () => {
    vi.stubEnv('MAESTRIA_DESCUENTO_INSTITUTO_PCT', '')
    const r = await resumenDelPago('agus', PEDIDO, '', 'Probabilidad')
    expect(r.cobro?.monto).toBe(1000)
    expect(r.descuentoInstituto).toBeNull()
    expect(materiaDelUsuarioEsDeUnInstitutoActivo).not.toHaveBeenCalled()
  })

  it('con un código del 30 % gana el código (700) y no hay beneficio del instituto', async () => {
    buscarCodigo.mockResolvedValue(codigo(30))
    const r = await resumenDelPago('agus', PEDIDO, 'codigo-x', 'Probabilidad')
    expect(r.cobro?.monto).toBe(700)
    expect(r.descuentoInstituto).toBeNull()
    expect(r.codigo).toMatchObject({ ok: true, porcentaje: 30 })
  })

  it('con un código del 10 % gana el instituto (800) y el código queda «no hace falta»', async () => {
    buscarCodigo.mockResolvedValue(codigo(10))
    const r = await resumenDelPago('agus', PEDIDO, 'codigo-x', 'Probabilidad')
    expect(r.cobro?.monto).toBe(800)
    expect(r.descuentoInstituto).toBe(25)
    expect(r.codigo).toMatchObject({ ok: false })
  })

  it('un plan de docente no consulta el instituto ni lo recibe', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_MENSUAL_BLOQUE', '1000')
    const r = await resumenDelPago('doc', { plan: 'particular', forma: 'mensual', cantidad: 1 }, '')
    expect(r.cobro?.monto).toBe(1000)
    expect(r.descuentoInstituto).toBeNull()
    expect(materiaDelUsuarioEsDeUnInstitutoActivo).not.toHaveBeenCalled()
  })
})

describe('COM3 · iniciarCheckout', () => {
  it('cobra 800 a Mercado Pago, guarda detalle.descuentoInstituto y deja codigo_id nulo', async () => {
    const r = await pagar()
    expect(r).toMatchObject({ ok: true, pagoId: 77 })
    // user, plan, forma, cantidad, monto_lista, monto, codigo_id, codigo, detalle
    expect(inserciones[0].v.slice(0, 8)).toEqual(['agus', 'pase_alumno', 'pase', 1, 1000, 800, null, null])
    expect(detalleInsertado()).toMatchObject({ descuentoInstituto: 25, materia: 57 })
    const preferencia = JSON.parse(String((vi.mocked(fetch).mock.calls[0][1] as { body: string }).body))
    expect(preferencia.items[0].unit_price).toBe(800)
  })

  it('con un código del 10 %: gana el instituto, el código no se registra ni se reserva', async () => {
    buscarCodigo.mockResolvedValue(codigo(10))
    await pagar('codigo-x')
    expect(inserciones[0].v.slice(4, 8)).toEqual([1000, 800, null, null])
    expect(detalleInsertado().descuentoInstituto).toBe(25)
    expect(registrarUso).not.toHaveBeenCalled()
    expect(reservarUso).not.toHaveBeenCalled()
  })

  it('con un código del 30 %: gana el código (700), con su id, y no marca el beneficio', async () => {
    buscarCodigo.mockResolvedValue(codigo(30))
    await pagar('codigo-x')
    expect(inserciones[0].v.slice(4, 8)).toEqual([1000, 700, 9, 'CODIGO-X'])
    expect(detalleInsertado().descuentoInstituto).toBeUndefined()
  })

  it('una materia que no es del instituto: monto 1000, sin marca', async () => {
    materiaDelUsuarioEsDeUnInstitutoActivo.mockResolvedValue(false)
    await pagar()
    expect(inserciones[0].v.slice(4, 8)).toEqual([1000, 1000, null, null])
    expect(detalleInsertado().descuentoInstituto).toBeUndefined()
  })

  it('un cuerpo con descuento, institucion o porcentaje no cambia nada: leerPedido los descarta y el servidor decide por la materia', async () => {
    materiaDelUsuarioEsDeUnInstitutoActivo.mockResolvedValue(false)
    const pedido = leerPedido({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57, descuento: 99, institucion: 1, porcentaje: 100, descuentoInstituto: 99 })
    expect(pedido).toEqual({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 })
    await pagar('', pedido as typeof PEDIDO)
    expect(inserciones[0].v.slice(4, 8)).toEqual([1000, 1000, null, null])
    expect(materiaDelUsuarioEsDeUnInstitutoActivo).toHaveBeenCalledWith('agus', 57)
  })

  it('el pago del beneficio también pide la declaración', async () => {
    const r = await iniciarCheckout({ userId: 'agus', email: null, pedido: PEDIDO, textoDelCodigo: '', urlBase: 'http://x', materia: 'P' })
    expect(r.ok).toBe(false)
    expect(inserciones).toHaveLength(0)
  })

  it('montoEsperado distinto: monto_cambio, sin fila ni preferencia; igual: cobra', async () => {
    const mal = await iniciarCheckout({ userId: 'agus', email: null, pedido: PEDIDO, textoDelCodigo: '', urlBase: 'http://x', materia: 'P', declaroAdulto: true, montoEsperado: 1000 })
    expect(mal).toMatchObject({ ok: false, codigo: 'monto_cambio' })
    expect(inserciones).toHaveLength(0)
    expect(fetch).not.toHaveBeenCalled()
    const bien = await iniciarCheckout({ userId: 'agus', email: null, pedido: PEDIDO, textoDelCodigo: '', urlBase: 'http://x', materia: 'P', declaroAdulto: true, montoEsperado: 800 })
    expect(bien).toMatchObject({ ok: true })
  })

  it('con el instituto activo y un código mayor (100 %, canje) gana el código y reservarUso se llama una sola vez', async () => {
    buscarCodigo.mockResolvedValue(codigo(100))
    sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('INSERT INTO pagos')) {
        inserciones.push({ q, v })
        return [{ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 0, codigo_id: 9, detalle: { canje: true, materia: 57 } }]
      }
      return []
    })
    const r = await pagar('codigo-x')
    expect(r).toMatchObject({ ok: true, canje: true })
    expect(reservarUso).toHaveBeenCalledTimes(1)
    // el canje deja el monto en 0 literal: user, plan, forma, cantidad, lista, codigo_id, codigo
    expect(inserciones[0].v.slice(4, 7)).toEqual([1000, 9, 'CODIGO-X'])
    expect(fetch).not.toHaveBeenCalled()
  })

  it('con el instituto activo y un código del 30 % gana el código (700) y no se canjea ni se reserva', async () => {
    buscarCodigo.mockResolvedValue(codigo(30))
    await pagar('codigo-x')
    expect(inserciones[0].v.slice(4, 8)).toEqual([1000, 700, 9, 'CODIGO-X'])
    expect(reservarUso).not.toHaveBeenCalled()
  })
})
