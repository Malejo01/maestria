import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** BI4 · El canje: un código del 100 % para el pase del alumno no pasa por Mercado Pago. */
const { sqlMock, buscarCodigo, reservarUso, liberarUso, registrarUso, acreditarPase, acreditarPaseHasta, captureRouteFailure } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  buscarCodigo: vi.fn(),
  reservarUso: vi.fn(),
  liberarUso: vi.fn(),
  registrarUso: vi.fn(),
  acreditarPase: vi.fn(),
  acreditarPaseHasta: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/codigos-descuento-server', () => ({ buscarCodigo, reservarUso, liberarUso, registrarUso }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPase, acreditarPaseHasta, materiaParaElPase: vi.fn(async () => null) }))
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
let actualizaciones: string[]
let previos: { id: number; materia: string }[]
beforeEach(() => {
  vi.clearAllMocks()
  inserciones = []
  actualizaciones = []
  previos = []
  vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  buscarCodigo.mockResolvedValue({ codigo: CODIGO, primerUsoDeLaPersona: null })
  reservarUso.mockResolvedValue('nuevo')
  acreditarPase.mockResolvedValue(true)
  acreditarPaseHasta.mockResolvedValue(true)
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('INSERT INTO pagos')) {
      inserciones.push({ q, v })
      return [{ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 0, codigo_id: 9, detalle: JSON.parse(String(v.find((x) => String(x).startsWith('{')))) }]
    }
    if (q.includes('UPDATE pagos')) actualizaciones.push(q)
    if (q.includes("detalle ->> 'canje'")) return previos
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
    expect(inserciones[0].q).toMatch(/'pendiente'/)
    // Recién después de acreditar, la fila pasa a aprobada.
    expect(actualizaciones.some((q) => /estado = 'aprobado'/.test(q))).toBe(true)
    // user, plan, forma, cantidad, monto_lista, (monto = 0 literal), codigo_id, codigo
    expect(inserciones[0].v.slice(0, 5)).toEqual(['agus', 'pase_alumno', 'pase', 1, 6000])
    expect(inserciones[0].q).toMatch(/,\s*0,\s*\?,\s*\?,\s*'pendiente'/)
    expect(JSON.parse(String(inserciones[0].v[7]))).toMatchObject({ canje: true, materia: 57 })
    // La misma acreditación que el webhook: el pase de esa materia y el uso del código.
    expect(acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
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
    expect(acreditarPaseHasta).not.toHaveBeenCalled()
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
    expect(acreditarPaseHasta).not.toHaveBeenCalled()
  })

  it('con menos del 100 % sigue yendo a Mercado Pago por la diferencia', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, porcentaje: 50 }, primerUsoDeLaPersona: null })
    sqlMock.mockImplementation(async (partes: TemplateStringsArray) => (partes.join('?').includes('INSERT INTO pagos') ? [{ id: 78 }] : []))
    const r = await pedir('INSTITUTO-27', { declaroAdulto: true })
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
    acreditarPaseHasta.mockRejectedValue(new Error('base caída'))
    await expect(pedir('INSTITUTO-27')).rejects.toThrow('base caída')
    expect(liberarUso).toHaveBeenCalledWith(9, 'agus')
  })

  it('si acreditar falla: la fila queda cancelada (no huérfana) y se libera el uso', async () => {
    acreditarPaseHasta.mockRejectedValue(new Error('base caída'))
    await expect(pedir('INSTITUTO-27')).rejects.toThrow()
    expect(actualizaciones.some((q) => /estado = 'cancelado'/.test(q))).toBe(true)
    expect(actualizaciones.some((q) => /estado = 'aprobado'/.test(q))).toBe(false)
    expect(liberarUso).toHaveBeenCalledWith(9, 'agus')
  })

  it('LS274b · si falla DESPUÉS de acreditar el pase (registrarUso), el canje sigue: el pase ya está acreditado, va a Sentry y no se cancela ni se libera el uso', async () => {
    registrarUso.mockRejectedValueOnce(new Error('base caída'))
    const r = await pedir('INSTITUTO-27')
    expect(r).toEqual({ ok: true, url: '/autodidacta/57', pagoId: 77, canje: true })
    expect(acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(actualizaciones.some((q) => /estado = 'cancelado'/.test(q))).toBe(false)
    expect(actualizaciones.some((q) => /estado = 'aprobado'/.test(q))).toBe(true)
    expect(liberarUso).not.toHaveBeenCalled()
  })

  it('segundo canje de la misma materia: idempotente, no vuelve a acreditar', async () => {
    reservarUso.mockResolvedValue('ya_estaba')
    previos = [{ id: 70, materia: '57' }]
    expect(await pedir('INSTITUTO-27')).toEqual({ ok: true, url: '/autodidacta/57', pagoId: 70, canje: true })
    expect(acreditarPaseHasta).not.toHaveBeenCalled()
    expect(inserciones).toHaveLength(0)
  })

  it('canje de OTRA materia con el mismo código: rechazado', async () => {
    reservarUso.mockResolvedValue('ya_estaba')
    previos = [{ id: 70, materia: '12' }]
    expect(await pedir('INSTITUTO-27')).toEqual({ ok: false, error: 'Ya usaste este código para otra materia. Con el pase seguís en esta.' })
    expect(acreditarPaseHasta).not.toHaveBeenCalled()
    expect(inserciones).toHaveLength(0)
  })

  it('si la persona ya había usado el código, el fallo no le saca ese uso', async () => {
    reservarUso.mockResolvedValue('ya_estaba')
    acreditarPaseHasta.mockRejectedValue(new Error('base caída'))
    await expect(pedir('INSTITUTO-27')).rejects.toThrow()
    expect(liberarUso).not.toHaveBeenCalled()
  })
})

describe('BI7b · sin precio cargado', () => {
  beforeEach(() => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '')
  })
  it('código del 100 %: el resumen ofrece el canje con monto 0', async () => {
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(true)
    expect(r.cobro?.monto).toBe(0)
    expect(r.codigo).toMatchObject({ ok: true, porcentaje: 100 })
  })
  it('código del 100 %: canjearPase acredita y deja la fila en monto 0', async () => {
    const r = await pedir('INSTITUTO-27')
    expect(r).toEqual({ ok: true, url: '/autodidacta/57', pagoId: 77, canje: true })
    expect(reservarUso).toHaveBeenCalledWith(9, 'agus')
    expect(inserciones[0].v.slice(0, 5)).toEqual(['agus', 'pase_alumno', 'pase', 1, 0])
    expect(inserciones[0].q).toMatch(/,\s*0,\s*\?,\s*\?,\s*'pendiente'/)
    expect(acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
  })
  it('código del 50 %: sin canje, como hoy (sin cobro)', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, porcentaje: 50 }, primerUsoDeLaPersona: null })
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(false)
    expect(r.cobro).toBeNull()
    expect(await pedir('INSTITUTO-27')).toEqual({ ok: false, error: 'Este plan todavía no está a la venta. Escribinos y te lo habilitamos.' })
    expect(reservarUso).not.toHaveBeenCalled()
  })
  it('código del 100 % no vigente: no canjea ni dice que cubre', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, activo: false }, primerUsoDeLaPersona: null })
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(false)
    expect(r.codigo).toMatchObject({ ok: false })
  })
})

describe('BI7b · sin precio, lo que no canjea', () => {
  beforeEach(() => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '')
  })
  const casos: [string, Record<string, unknown>][] = [
    ['vencido', { venceEl: new Date('2020-01-01') }],
    ['agotado', { usosMaximos: 1, usosHechos: 1 }],
    ['de otro destino', { aplica: 'particular', forma: 'mensual' }],
  ]
  for (const [nombre, extra] of casos) {
    it(`código del 100 % ${nombre}: no canjea`, async () => {
      buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, ...extra }, primerUsoDeLaPersona: null })
      const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
      expect(r.canje).toBe(false)
      expect(r.codigo).toMatchObject({ ok: false })
      expect(await pedir('INSTITUTO-27')).toMatchObject({ ok: false })
      expect(reservarUso).not.toHaveBeenCalled()
      expect(acreditarPaseHasta).not.toHaveBeenCalled()
    })
  }
  it('el 100 % sin canje deja el cobro en null (precio a confirmar)', async () => {
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(true)
    sqlMock.mockRejectedValue({ code: '42P01' })
    const sin = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(sin.canje).toBe(false)
    expect(sin.cobro).toBeNull()
  })
  it('código del 100 % sobre el plan particular sin precio: sigue dando sinPrecio', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_PARTICULAR_BASICO', '')
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, aplica: 'particular', forma: 'mensual' }, primerUsoDeLaPersona: null })
    const r = await iniciarCheckout({ userId: 'agus', email: null, pedido: { plan: 'particular', forma: 'mensual', cantidad: 1 } as never, textoDelCodigo: 'X', urlBase: 'http://localhost:3000' })
    expect(r).toEqual({ ok: false, error: 'Este plan todavía no está a la venta. Escribinos y te lo habilitamos.' })
    expect(reservarUso).not.toHaveBeenCalled()
  })
})

describe('L59 (K16) · sin precio', () => {
  it('aun con checkout, el resumen trae cómo escribirnos', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_PARTICULAR_BASICO', '')
    vi.stubEnv('MAESTRIA_PRECIO_MENSUAL_BLOQUE', '')
    vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-1')
    buscarCodigo.mockResolvedValue(null)
    const r = await resumenDelPago('agus', { plan: 'particular', forma: 'mensual', cantidad: 1 } as never, '')
    expect(r.cobro).toBeNull()
    expect(r.manual).not.toBeNull()
    expect(r.manual?.link).toBeNull()
  })
})

describe('resumenDelPago · canje', () => {
  it('con un 100 % para el pase avisa que se canjea (y no ofrece el pago manual)', async () => {
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(true)
    expect(r.cobro?.monto).toBe(0)
    expect(r.manual).toBeNull()
  })
  it('si ya canjeó el código en otra materia, el resumen no ofrece el canje y lo muestra como no aplicable', async () => {
    previos = [{ id: 70, materia: '12' }]
    const r = await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')
    expect(r.canje).toBe(false)
    expect(r.codigo).toMatchObject({ ok: false, motivo: 'Ya usaste este código para otra materia. Con el pase seguís en esta.' })
  })
  it('con menos del 100 % no hay canje', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, porcentaje: 50 }, primerUsoDeLaPersona: null })
    expect((await resumenDelPago('agus', PEDIDO, 'INSTITUTO-27', 'Didáctica')).canje).toBe(false)
  })
})

describe('iniciarCheckout · BO2 · la declaración del pase', () => {
  it('el canje al 100 % no es un pago: acredita sin la declaración', async () => {
    const r = await pedir('instituto-27', { declaroAdulto: false })
    expect(r).toMatchObject({ ok: true, canje: true })
  })

  it('un código parcial (50 %) sin la declaración: se rechaza y no se crea el pago ni se llama a Mercado Pago', async () => {
    buscarCodigo.mockResolvedValue({ codigo: { ...CODIGO, porcentaje: 50 }, primerUsoDeLaPersona: null })
    const r = await pedir('instituto-27')
    expect(r).toMatchObject({ ok: false })
    expect(inserciones).toHaveLength(0)
    expect(fetch).not.toHaveBeenCalled()
    // Con la declaración, sigue.
    const con = await pedir('instituto-27', { declaroAdulto: true })
    expect(con).toMatchObject({ ok: true })
    expect(JSON.parse(String(inserciones[0].v[8]))).toMatchObject({ declaracionAdulto: true })
  })
})
