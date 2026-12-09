import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** BI4 · El canje: un código del 100 % para el pase del alumno no pasa por Mercado Pago. */
const { sqlMock, buscarCodigo, reservarUso, liberarUso, registrarUso, acreditarPase, captureRouteFailure } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  buscarCodigo: vi.fn(),
  reservarUso: vi.fn(),
  liberarUso: vi.fn(),
  registrarUso: vi.fn(),
  acreditarPase: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/codigos-descuento-server', () => ({ buscarCodigo, reservarUso, liberarUso, registrarUso }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPase }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan: vi.fn(), marcarFundadora: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos: vi.fn(), validarCodigoDeReferido: vi.fn(async () => null) }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))

import { iniciarCheckout, resumenDelPago } from './pagos-server'

const CODIGO = { id: 9, codigo: 'INSTITUTO-27', porcentaje: 100, aplica: 'pase_alumno', forma: 'pase', meses: null, usosMaximos: 50, usosHechos: 0, venceEl: null, fundadora: false, activo: true, nota: null }
const PEDIDO = { plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57 } as const
const pedir = (codigo: string, extra: Record<string, unknown> = {}) =>
  iniciarCheckout({ userId: 'agus', email: null, pedido: PEDIDO, textoDelCodigo: codigo, urlBase: 'http://localhost:3000', materia: 'Didáctica', ...extra })

let inserciones: { q: string; v: unknown[] }[]
beforeEach(() => {
  vi.clearAllMocks()
  inserciones = []
  vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  buscarCodigo.mockResolvedValue({ codigo: CODIGO, primerUsoDeLaPersona: null })
  reservarUso.mockResolvedValue('nuevo')
  acreditarPase.mockResolvedValue(true)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('INSERT INTO pagos')) {
      inserciones.push({ q, v })
      return [{ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 0, codigo_id: 9, detalle: { canje: true, materia: 57 } }]
    }
    return []
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: 'pref-1', init_point: 'https://mp/real' }))))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('iniciarCheckout · canje', () => {
  it('con un 100 % acredita el pase sin Mercado Pago, deja la fila en $0 con {canje:true} y cuenta el uso', async () => {
    const r = await pedir('instituto-27')
    expect(r).toEqual({ ok: true, url: '/autodidacta/57', pagoId: 77, canje: true })
    expect(fetch).not.toHaveBeenCalled()
    expect(reservarUso).toHaveBeenCalledWith(9, 'agus')
    expect(inserciones).toHaveLength(1)
    expect(inserciones[0].q).toMatch(/'aprobado'/)
    // user, plan, forma, cantidad, monto_lista, (monto = 0 literal), codigo_id, codigo
    expect(inserciones[0].v.slice(0, 5)).toEqual(['agus', 'pase_alumno', 'pase', 1, 6000])
    expect(inserciones[0].q).toMatch(/,\s*0,\s*\?,\s*\?,\s*'aprobado'/)
    expect(JSON.parse(String(inserciones[0].v[7]))).toMatchObject({ canje: true, materia: 57 })
    // La misma acreditación que el webhook: el pase de esa materia y el uso del código.
    expect(acreditarPase).toHaveBeenCalledWith('agus', 57)
    expect(registrarUso).toHaveBeenCalledWith(9, 'agus')
    expect(liberarUso).not.toHaveBeenCalled()
  })

  it('funciona aunque Mercado Pago no esté configurado', async () => {
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    expect(await pedir('INSTITUTO-27')).toMatchObject({ ok: true, canje: true })
  })

  it('código agotado (tope de usos): no acredita nada y lo dice', async () => {
    reservarUso.mockResolvedValue('agotado')
    const r = await pedir('INSTITUTO-27')
    expect(r).toEqual({ ok: false, error: 'Ese código ya se usó todas las veces que se podía.' })
    expect(inserciones).toHaveLength(0)
    expect(acreditarPase).not.toHaveBeenCalled()
  })

  it('el tope se valida de nuevo al canjear: un código que ya llegó al tope ni se reserva', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, usosMaximos: 1, usosHechos: 1 }, primerUsoDeLaPersona: null })
    expect(await pedir('INSTITUTO-27')).toEqual({ ok: false, error: 'Ese código ya se usó todas las veces que se podía.' })
    expect(reservarUso).not.toHaveBeenCalled()
  })

  it('un código que no aplica a pase_alumno se rechaza y no canjea', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, aplica: 'particular', forma: 'mensual' }, primerUsoDeLaPersona: null })
    expect(await pedir('SOLO-PARTICULAR')).toEqual({ ok: false, error: 'Ese código no vale para este plan.' })
    expect(reservarUso).not.toHaveBeenCalled()
    expect(acreditarPase).not.toHaveBeenCalled()
  })

  it('con menos del 100 % sigue yendo a Mercado Pago por la diferencia', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, porcentaje: 50 }, primerUsoDeLaPersona: null })
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('INSERT INTO pagos') ? [{ id: 78 }] : []))
    const r = await pedir('INSTITUTO-27')
    expect(r).toMatchObject({ ok: true, pagoId: 78 })
    expect((r as { canje?: boolean }).canje).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse(String((vi.mocked(fetch).mock.calls[0][1] as RequestInit).body)).items[0].unit_price).toBe(3000)
    expect(reservarUso).not.toHaveBeenCalled()
  })

  it('sin código y sin Mercado Pago, sigue la válvula de siempre', async () => {
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', '')
    expect(await pedir('')).toMatchObject({ ok: false })
    expect(reservarUso).not.toHaveBeenCalled()
  })

  it('si algo falla después de reservar un uso nuevo, el uso se devuelve', async () => {
    acreditarPase.mockRejectedValue(new Error('base caída'))
    await expect(pedir('INSTITUTO-27')).rejects.toThrow('base caída')
    expect(liberarUso).toHaveBeenCalledWith(9, 'agus')
  })

  it('si la persona ya había usado el código, el fallo no le saca ese uso', async () => {
    reservarUso.mockResolvedValue('ya_estaba')
    acreditarPase.mockRejectedValue(new Error('base caída'))
    await expect(pedir('INSTITUTO-27')).rejects.toThrow()
    expect(liberarUso).not.toHaveBeenCalled()
  })
})

describe('resumenDelPago · canje', () => {
  it('con un 100 % para el pase avisa que se canjea (y no ofrece el pago manual)', async () => {
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(true)
    expect(r.cobro?.monto).toBe(0)
    expect(r.manual).toBeNull()
  })
  it('con menos del 100 % no hay canje', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, porcentaje: 50 }, primerUsoDeLaPersona: null })
    expect((await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')).canje).toBe(false)
  })
})
