import { createHmac } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * BQ2 · Las fallas del webhook de Mercado Pago, con el cliente de Mercado Pago y la base simulados (nunca las credenciales
 * reales): pago pendiente que después se aprueba, webhook repetido (ni pase, ni plan, ni uso del código, ni fundadora, ni premio
 * de referido, ni hito `primer_pago`, ni evento a Meta), firma mal o ausente (401 sin tocar la base ni preguntarle a Mercado Pago)
 * y monto o moneda que no coinciden con el precio. Complementa a `route.test.ts` (aprobado, rechazado, repetido, monto).
 * El camino del pago no manda mails: no hay nada que duplicar ahí (se deja dicho en el último test).
 */
const { sqlMock, acreditarPlan, marcarFundadora, registrarUso, acreditarPase, marcarHitoDespues, premiarReferidos, captureRouteFailure } = vi.hoisted(() => ({
  sqlMock: vi.fn(),
  acreditarPlan: vi.fn(),
  marcarFundadora: vi.fn(),
  registrarUso: vi.fn(),
  acreditarPase: vi.fn(),
  marcarHitoDespues: vi.fn(),
  premiarReferidos: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan, marcarFundadora }))
vi.mock('@/lib/codigos-descuento-server', () => ({ registrarUso, buscarCodigo: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure }))
vi.mock('@/lib/auth-session', () => ({ getViewer: vi.fn(), getTeacherViewer: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPaseHasta: vi.fn(async () => true), acreditarPase, materiaParaElPase: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos, validarCodigoDeReferido: vi.fn(async () => null) }))

import { POST } from './route'

const SECRETO = 'secreto-de-prueba'
type Pago = { id: number; user_id: string; plan: string; forma: string; cantidad: number; monto: number; codigo_id: number | null; detalle: unknown; estado: string; mp_payment_id: string | null }
let pagos: Pago[]
let respuestaDeMercadoPago: { id: number; status: string; external_reference: string | null; transaction_amount?: number; currency_id?: string }
let escrituras: string[]
let planNotas: string | null
let consultaDeAprobar = ''

const firmar = (dataId: string, secreto = SECRETO) => {
  const ts = '1700000000'
  return `ts=${ts},v1=${createHmac('sha256', secreto).update(`id:${dataId};request-id:req-1;ts:${ts};`).digest('hex')}`
}

function pedido(dataId: string | null, cabeceras: Record<string, string | null> = {}) {
  const base: Record<string, string> = { 'Content-Type': 'application/json', 'x-request-id': 'req-1' }
  if (dataId) base['x-signature'] = firmar(dataId)
  for (const [k, v] of Object.entries(cabeceras)) {
    if (v === null) delete base[k]
    else base[k] = v
  }
  const consulta = dataId ? `?data.id=${dataId}&type=payment` : '?type=payment'
  return new Request(`http://x/api/pagos/mercadopago${consulta}`, {
    method: 'POST',
    headers: base,
    body: JSON.stringify({ type: 'payment', action: 'payment.updated', data: dataId ? { id: dataId } : {} }),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  vi.stubEnv('MERCADOPAGO_WEBHOOK_SECRET', SECRETO)
  pagos = [{ id: 41, user_id: 'silvana', plan: 'particular', forma: 'mensual', cantidad: 1, monto: 10000, codigo_id: 7, detalle: { dias: 30, fundadora: true, descripcion: 'Plan Particular · 1 bloque · mes' }, estado: 'pendiente', mp_payment_id: null }]
  respuestaDeMercadoPago = { id: 9001, status: 'approved', external_reference: '41', transaction_amount: 10000, currency_id: 'ARS' }
  escrituras = []
  planNotas = null
  consultaDeAprobar = ''
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(respuestaDeMercadoPago))))
  sqlMock.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes("SET estado = 'aprobado'")) {
      escrituras.push('aprobar')
      consultaDeAprobar = q
      const p = pagos.find((x) => x.id === v[1] && x.estado !== 'aprobado')
      if (!p) return []
      p.estado = 'aprobado'
      p.mp_payment_id = String(v[0])
      return [p]
    }
    if (q.includes("SET estado = 'pendiente'")) {
      // El monto no coincidió: vuelve a «pendiente» y queda marcado para revisar.
      escrituras.push('revisar')
      const p = pagos.find((x) => x.id === v[1])
      if (p) {
        p.estado = 'pendiente'
        p.detalle = { ...(p.detalle as object), ...JSON.parse(String(v[0])) }
      }
      return []
    }
    if (q.includes('UPDATE pagos SET estado =')) {
      escrituras.push('estado')
      const p = pagos.find((x) => x.id === v[2] && x.estado !== 'aprobado')
      if (p) p.estado = String(v[0])
      return []
    }
    if (q.includes('SELECT mp_payment_id FROM pagos')) {
      const p = pagos.find((x) => x.id === v[0] && x.estado === 'aprobado')
      return p ? [{ mp_payment_id: p.mp_payment_id }] : []
    }
    if (q.includes('SELECT plan_vence_el')) return [{ plan_vence_el: null, plan_notas: planNotas }]
    return []
  })
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const acreditaciones = () => ({
  plan: acreditarPlan.mock.calls.length,
  pase: acreditarPase.mock.calls.length,
  uso: registrarUso.mock.calls.length,
  fundadora: marcarFundadora.mock.calls.length,
  referidos: premiarReferidos.mock.calls.length,
  hito: marcarHitoDespues.mock.calls.length,
})
const NADA = { plan: 0, pase: 0, uso: 0, fundadora: 0, referidos: 0, hito: 0 }

describe('BQ2 · pago pendiente', () => {
  it.each(['pending', 'in_process', 'authorized'])('«%s»: queda pendiente y no activa nada (ni plan, ni uso del código, ni hito)', async (status) => {
    respuestaDeMercadoPago.status = status
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ ok: true, resultado: 'pendiente' })
    expect(pagos[0].estado).toBe('pendiente')
    expect(acreditaciones()).toEqual(NADA)
  })

  it('pendiente primero y aprobado después: recién con el aprobado se activa, una sola vez', async () => {
    respuestaDeMercadoPago.status = 'in_process'
    await POST(pedido('9001'))
    expect(acreditaciones()).toEqual(NADA)

    respuestaDeMercadoPago.status = 'approved'
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'acreditado' })
    expect(pagos[0].estado).toBe('aprobado')
    expect(pagos[0].mp_payment_id).toBe('9001')
    expect(acreditaciones()).toEqual({ plan: 1, pase: 0, uso: 1, fundadora: 1, referidos: 1, hito: 1 })
  })

  it('el pase de alumno pendiente tampoco acredita el pase hasta que llega el aprobado', async () => {
    pagos[0] = { ...pagos[0], user_id: 'sofia', plan: 'pase_alumno', forma: 'pase', monto: 3000, detalle: { dias: 0, fundadora: false, materia: 57 } }
    respuestaDeMercadoPago = { ...respuestaDeMercadoPago, status: 'pending', transaction_amount: 3000 }
    acreditarPase.mockResolvedValue(true)
    await POST(pedido('9001'))
    expect(acreditarPase).not.toHaveBeenCalled()
    respuestaDeMercadoPago.status = 'approved'
    await POST(pedido('9001'))
    expect(acreditarPase).toHaveBeenCalledTimes(1)
    expect(acreditarPase).toHaveBeenCalledWith('sofia', 57)
  })
})

describe('BQ2 · pago rechazado', () => {
  it.each(['rejected', 'cancelled', 'refunded', 'charged_back'])('«%s»: no activa nada y el pago queda fuera de «aprobado»', async (status) => {
    respuestaDeMercadoPago.status = status
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ ok: true, resultado: 'rechazado' })
    expect(pagos[0].estado).not.toBe('aprobado')
    expect(acreditaciones()).toEqual(NADA)
  })

  it('un rechazo que llega DESPUÉS de un aprobado no desacredita ni vuelve a tocar el pago (el aprobado manda)', async () => {
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('aprobado')
    respuestaDeMercadoPago.status = 'rejected'
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('aprobado')
    expect(acreditaciones()).toEqual({ plan: 1, pase: 0, uso: 1, fundadora: 1, referidos: 1, hito: 1 })
  })
})

describe('BQ2 · webhook repetido', () => {
  it('el mismo aprobado tres veces: plan, uso del código, fundadora, premio de referido e hito `primer_pago`, una sola vez', async () => {
    for (let i = 0; i < 3; i++) await POST(pedido('9001'))
    expect(acreditaciones()).toEqual({ plan: 1, pase: 0, uso: 1, fundadora: 1, referidos: 1, hito: 1 })
    expect(marcarHitoDespues).toHaveBeenCalledWith('silvana', 'primer_pago', undefined, expect.any(Function))
  })

  it('dos notificaciones que llegan a la vez: solo una acredita', async () => {
    const [a, b] = await Promise.all([POST(pedido('9001')), POST(pedido('9001'))])
    const resultados = [(await a.json()).resultado, (await b.json()).resultado].sort()
    expect(resultados).toEqual(['acreditado', 'ya_estaba'])
    expect(acreditaciones()).toEqual({ plan: 1, pase: 0, uso: 1, fundadora: 1, referidos: 1, hito: 1 })
  })

  it('el pase de alumno repetido no acredita el pase dos veces', async () => {
    pagos[0] = { ...pagos[0], user_id: 'sofia', plan: 'pase_alumno', forma: 'pase', monto: 3000, detalle: { dias: 0, fundadora: false, materia: 57 } }
    respuestaDeMercadoPago.transaction_amount = 3000
    acreditarPase.mockResolvedValue(true)
    await POST(pedido('9001'))
    await POST(pedido('9001'))
    expect(acreditarPase).toHaveBeenCalledTimes(1)
    expect(acreditarPlan).not.toHaveBeenCalled()
    expect(marcarHitoDespues).toHaveBeenCalledTimes(1)
  })

  it('el repetido responde 200 y `ya_estaba` (Mercado Pago deja de reintentar)', async () => {
    await POST(pedido('9001'))
    const res = await POST(pedido('9001'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, resultado: 'ya_estaba' })
  })

  it('la idempotencia real vive en el SQL: el paso a «aprobado» es un UPDATE condicionado a «no estaba aprobado» y devuelve la fila', async () => {
    // La base de estos tests es una simulación: este test ata la simulación a la consulta de verdad.
    const fuente = await import('node:fs').then((fs) => fs.readFileSync('lib/pagos-server.ts', 'utf8'))
    expect(fuente).toMatch(/SET estado = 'aprobado'[\s\S]{0,200}WHERE id = \$\{pagoId\} AND estado <> 'aprobado'\s+RETURNING/)
  })

  it('el camino del pago no manda mails: no hay un mail que se pueda duplicar', async () => {
    // Si algún día se suma un mail de «pago acreditado», este test tiene que crecer con su propia aserción de «una sola vez».
    const fuente = await import('node:fs').then((fs) => fs.readFileSync('lib/pagos-server.ts', 'utf8'))
    expect(fuente).not.toMatch(/resend|sendMail|enviarCorreo|enviarMail/i)
  })
})

describe('BQ2 · firma mal o ausente', () => {
  const sinTocarNada = () => {
    expect(fetch).not.toHaveBeenCalled()
    expect(sqlMock).not.toHaveBeenCalled()
    expect(acreditaciones()).toEqual(NADA)
  }

  it('sin cabecera x-signature: 401 sin consultar ni escribir', async () => {
    const res = await POST(pedido('9001', { 'x-signature': null }))
    expect(res.status).toBe(401)
    sinTocarNada()
  })

  it('firma con la clave equivocada: 401', async () => {
    const res = await POST(pedido('9001', { 'x-signature': firmar('9001', 'otra-clave') }))
    expect(res.status).toBe(401)
    sinTocarNada()
  })

  it('firma de OTRO pago (la de 9002 con data.id 9001): 401', async () => {
    const res = await POST(pedido('9001', { 'x-signature': firmar('9002') }))
    expect(res.status).toBe(401)
    sinTocarNada()
  })

  it.each([['basura', 'sin ts ni v1'], ['ts=1700000000', 'sin v1'], ['v1=abcd', 'sin ts'], ['ts=1700000000,v1=zz', 'v1 que no es hexadecimal'], ['', 'vacía']])('firma mal formada «%s» (%s): 401', async (firma) => {
    const res = await POST(pedido('9001', { 'x-signature': firma }))
    expect(res.status).toBe(401)
    sinTocarNada()
  })

  it('sin `data.id`: 401 (no se puede verificar a qué pago se refiere)', async () => {
    const res = await POST(pedido(null, { 'x-signature': firmar('9001') }))
    expect(res.status).toBe(401)
    sinTocarNada()
  })

  it('sin MERCADOPAGO_WEBHOOK_SECRET configurado, todo es 401 (nunca se acepta «sin clave»)', async () => {
    vi.stubEnv('MERCADOPAGO_WEBHOOK_SECRET', '')
    const res = await POST(pedido('9001'))
    expect(res.status).toBe(401)
    sinTocarNada()
  })

  it('una firma vieja reusada con el pago aprobado de otro: 401 y la base no se toca', async () => {
    const res = await POST(pedido('9001', { 'x-request-id': 'req-distinto' }))
    expect(res.status).toBe(401)
    sinTocarNada()
  })
})

describe('BQ2 · el monto y la moneda tienen que coincidir con el precio', () => {
  it('monto menor al pedido: no acredita, vuelve a «pendiente» y queda marcado para revisar con lo que se cobró', async () => {
    respuestaDeMercadoPago.transaction_amount = 100
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'pendiente' })
    expect(pagos[0].estado).toBe('pendiente')
    expect(pagos[0].detalle).toMatchObject({ revisar: 'montoDistinto', montoCobrado: 100 })
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(acreditaciones()).toEqual(NADA)
  })

  it('monto mayor al pedido: tampoco se acredita solo', async () => {
    respuestaDeMercadoPago.transaction_amount = 99999
    await POST(pedido('9001'))
    expect(acreditaciones()).toEqual(NADA)
    expect(pagos[0].detalle).toMatchObject({ revisar: 'montoDistinto' })
  })

  it('la notificación repetida de un monto que no coincide sigue sin acreditar', async () => {
    respuestaDeMercadoPago.transaction_amount = 100
    await POST(pedido('9001'))
    await POST(pedido('9001'))
    expect(acreditaciones()).toEqual(NADA)
  })

  it('una diferencia de hasta $1 (redondeo) sí se acepta', async () => {
    respuestaDeMercadoPago.transaction_amount = 10000.5
    await POST(pedido('9001'))
    expect(acreditarPlan).toHaveBeenCalledTimes(1)
  })

  it('moneda ARS con el monto justo: acredita (control de los tests de moneda)', async () => {
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'acreditado' })
  })

  // BQ2-1 (arreglado en BQ2b): la moneda tiene que ser ARS; si no, no se acredita y queda para revisar.
  it('BQ2-1 · una moneda que no es ARS con el mismo monto no acredita: queda para revisar como «monedaDistinta» (Sentry una vez)', async () => {
    respuestaDeMercadoPago.currency_id = 'USD'
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'pendiente' })
    expect(pagos[0].estado).toBe('pendiente')
    expect(pagos[0].detalle).toMatchObject({ revisar: 'monedaDistinta', monedaCobrada: 'USD', montoCobrado: 10000 })
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(captureRouteFailure.mock.calls[0][1]).toMatchObject({ operation: 'monedaDistinta' })
    expect(acreditaciones()).toEqual(NADA)
  })

  it('BQ2-1 · la moneda en minúsculas o con otro código tampoco pasa (solo «ARS» exacto)', async () => {
    for (const moneda of ['ars', 'BRL', 'USD']) {
      respuestaDeMercadoPago.currency_id = moneda
      await POST(pedido('9001'))
    }
    expect(acreditaciones()).toEqual(NADA)
  })

  it('BQ2-1 · si Mercado Pago no manda la moneda, tampoco se acredita: queda para revisar como «montoDesconocido»', async () => {
    delete respuestaDeMercadoPago.currency_id
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('pendiente')
    expect(pagos[0].detalle).toMatchObject({ revisar: 'montoDesconocido' })
    expect(acreditaciones()).toEqual(NADA)
  })

  // BQ2-2 (arreglado en BQ2b): sin monto no se puede comparar con el precio.
  it('BQ2-2 · una respuesta sin monto no acredita: queda para revisar como «montoDesconocido» (Sentry una vez)', async () => {
    delete respuestaDeMercadoPago.transaction_amount
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'pendiente' })
    expect(pagos[0].estado).toBe('pendiente')
    expect(pagos[0].detalle).toMatchObject({ revisar: 'montoDesconocido' })
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(captureRouteFailure.mock.calls[0][1]).toMatchObject({ operation: 'montoDesconocido' })
    expect(acreditaciones()).toEqual(NADA)
  })

  it('BQ2-2 · el pago que quedó para revisar se acredita cuando una notificación posterior trae moneda y monto correctos', async () => {
    delete respuestaDeMercadoPago.transaction_amount
    await POST(pedido('9001'))
    respuestaDeMercadoPago.transaction_amount = 10000
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'acreditado' })
    expect(acreditaciones()).toEqual({ plan: 1, pase: 0, uso: 1, fundadora: 1, referidos: 1, hito: 1 })
  })
})

describe('BQ2 · lo que no se puede resolver', () => {
  it('external_reference que no es de un pago nuestro: no escribe nada y responde 200', async () => {
    respuestaDeMercadoPago.external_reference = 'otra-cosa'
    const res = await POST(pedido('9001'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ resultado: 'desconocido' })
    expect(escrituras).toEqual([])
    expect(acreditaciones()).toEqual(NADA)
  })

  it('un id de pago que Mercado Pago no conoce (404): 200 con ok:false, queda en Sentry y no se acredita', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
    const res = await POST(pedido('9001'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: false })
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    expect(acreditaciones()).toEqual(NADA)
  })

  it('si falla la base al acreditar: 200 con ok:false (Mercado Pago reintenta por su cuenta) y queda en Sentry', async () => {
    acreditarPlan.mockRejectedValueOnce(new Error('base caída'))
    const res = await POST(pedido('9001'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: false })
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    // LS274b · y la fila quedó para reintentar, marcada: no «aprobada» sin acreditar.
    expect(pagos[0].estado).toBe('pendiente')
    expect((pagos[0].detalle as { revisar?: string }).revisar).toBe('falloAlAcreditar')
  })
})

describe('LS274 · si falla la acreditación DESPUÉS de cobrar, el pago no queda «aprobado» sin acreditar', () => {
  it('acreditarPlan falla: la fila vuelve a «pendiente» marcada para revisar, y el reintento de Mercado Pago sí acredita (una sola vez)', async () => {
    acreditarPlan.mockRejectedValueOnce(new Error('base caída'))
    const primera = await POST(pedido('9001'))
    expect(await primera.json()).toMatchObject({ ok: false })
    // Antes quedaba «aprobado» para siempre: el reintento daba `ya_estaba` y la persona pagaba sin plan.
    expect(pagos[0].estado).toBe('pendiente')
    expect((pagos[0].detalle as { revisar?: string }).revisar).toBe('falloAlAcreditar')
    expect(captureRouteFailure).toHaveBeenCalled()

    const reintento = await POST(pedido('9001'))
    expect(await reintento.json()).toMatchObject({ ok: true, resultado: 'acreditado' })
    expect(pagos[0].estado).toBe('aprobado')
    expect(acreditarPlan).toHaveBeenCalledTimes(2) // la que falló y la que acreditó: el plan se suma una sola vez
    expect(acreditaciones()).toMatchObject({ uso: 1, fundadora: 1 })

    const tercera = await POST(pedido('9001'))
    expect(await tercera.json()).toMatchObject({ resultado: 'ya_estaba' })
    expect(acreditarPlan).toHaveBeenCalledTimes(2)
  })

  it('el pase de alumno: si acreditarPase lanza, también queda para reintentar', async () => {
    pagos[0] = { ...pagos[0], user_id: 'sofia', plan: 'pase_alumno', forma: 'pase', monto: 3000, codigo_id: null, detalle: { dias: 0, fundadora: false, materia: 57 } }
    respuestaDeMercadoPago = { ...respuestaDeMercadoPago, transaction_amount: 3000 }
    acreditarPase.mockRejectedValueOnce(new Error('base caída'))
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('pendiente')
    acreditarPase.mockResolvedValue(true)
    const reintento = await POST(pedido('9001'))
    expect(await reintento.json()).toMatchObject({ resultado: 'acreditado' })
    expect(acreditarPase).toHaveBeenCalledTimes(2)
  })

  it('si el plan YA se acreditó y falla lo que sigue (uso del código, fundadora): no se revierte (el reintento sumaría el plan dos veces) y queda en Sentry', async () => {
    registrarUso.mockRejectedValueOnce(new Error('base caída'))
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ ok: true, resultado: 'acreditado' })
    expect(pagos[0].estado).toBe('aprobado')
    expect(acreditarPlan).toHaveBeenCalledTimes(1)
    expect(captureRouteFailure).toHaveBeenCalledTimes(1)
    const repetido = await POST(pedido('9001'))
    expect(await repetido.json()).toMatchObject({ resultado: 'ya_estaba' })
    expect(acreditarPlan).toHaveBeenCalledTimes(1)
  })

  it('LS274b · escritura parcial: el plan ya se escribió (la respuesta se perdió) y el reintento solo aprueba, sin sumar los días dos veces', async () => {
    const { lineaDeAcreditacion } = await vi.importActual<typeof import('@/lib/planes-server')>('@/lib/planes-server')
    acreditarPlan.mockImplementationOnce(async (params: Parameters<typeof lineaDeAcreditacion>[0]) => {
      planNotas = lineaDeAcreditacion({ ...params, ahora: new Date() }) // la base lo confirmó, con la línea real de acreditarPlan...
      throw new Error('se cortó la respuesta') // ...pero la respuesta no llegó
    })
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('pendiente')
    const reintento = await POST(pedido('9001'))
    expect(await reintento.json()).toMatchObject({ ok: true, resultado: 'acreditado' })
    expect(pagos[0].estado).toBe('aprobado')
    expect(acreditarPlan).toHaveBeenCalledTimes(1) // no se vuelve a acreditar
    expect(acreditaciones()).toMatchObject({ uso: 1, fundadora: 1 })
  })

  it('LS274b · la línea de OTRO pago (pago 410) no cuenta como «ya acreditado» del pago 41', async () => {
    planNotas = '10/12/2026 · Mercado Pago, pago 410 · nivel 1'
    await POST(pedido('9001'))
    expect(acreditarPlan).toHaveBeenCalledTimes(1)
  })

  it('LS274b · al aprobar (también tras un reintento) se le saca `revisar` al detalle', async () => {
    await POST(pedido('9001'))
    expect(consultaDeAprobar).toContain("- 'revisar'")
  })
})

describe('LS369 · avisos fuera de orden y pagos ajenos', () => {
  const avisos = (operation: string) => captureRouteFailure.mock.calls.filter((c) => (c[1] as { operation?: string })?.operation === operation)

  it('«refunded» o «charged_back» DESPUÉS de acreditar: el plan sigue (decisión pendiente) pero queda un aviso en Sentry', async () => {
    await POST(pedido('9001'))
    for (const status of ['refunded', 'charged_back']) {
      respuestaDeMercadoPago.status = status
      await POST(pedido('9001'))
    }
    expect(pagos[0].estado).toBe('aprobado')
    expect(acreditaciones().plan).toBe(1)
    expect(avisos('reembolsoDeUnPagoAcreditado')).toHaveLength(2)
  })

  it('«refunded» de un pago que nunca se acreditó: no avisa (no hay nada que devolver)', async () => {
    respuestaDeMercadoPago.status = 'refunded'
    await POST(pedido('9001'))
    expect(avisos('reembolsoDeUnPagoAcreditado')).toHaveLength(0)
  })

  it('«approved» después de «refunded»: manda lo que dice Mercado Pago ahora (la consulta), y acredita una sola vez', async () => {
    respuestaDeMercadoPago.status = 'refunded'
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('cancelado')
    expect(acreditaciones()).toEqual(NADA)
    respuestaDeMercadoPago.status = 'approved'
    await POST(pedido('9001'))
    await POST(pedido('9001'))
    expect(pagos[0].estado).toBe('aprobado')
    expect(acreditaciones().plan).toBe(1)
  })

  it('otro pago de Mercado Pago aprobado contra la misma fila ya acreditada: no acredita de nuevo y avisa que cobró dos veces', async () => {
    await POST(pedido('9001'))
    respuestaDeMercadoPago = { ...respuestaDeMercadoPago, id: 9002 }
    const res = await POST(pedido('9002'))
    expect(await res.json()).toMatchObject({ resultado: 'ya_estaba' })
    expect(acreditaciones().plan).toBe(1)
    expect(avisos('pagoDuplicado')).toHaveLength(1)
  })

  it('el aviso repetido del MISMO pago no se toma por un cobro doble', async () => {
    for (let i = 0; i < 3; i++) await POST(pedido('9001'))
    expect(avisos('pagoDuplicado')).toHaveLength(0)
  })

  it.each(['4.1e1', '0x29', ' 41 ', '-41', '41.0', '99999999999', '0', ''])('external_reference «%s» no es un id nuestro: no escribe nada', async (ref) => {
    respuestaDeMercadoPago.external_reference = ref
    const res = await POST(pedido('9001'))
    expect(await res.json()).toMatchObject({ resultado: 'desconocido' })
    expect(escrituras).toEqual([])
    expect(acreditaciones()).toEqual(NADA)
  })

  it('un pago aprobado cuya referencia es de otra fila acredita a esa fila (no a la que figura en el aviso), y solo si el monto coincide', async () => {
    pagos.push({ ...pagos[0], id: 42, user_id: 'otra-persona', monto: 20000, codigo_id: null, detalle: { dias: 30 } })
    respuestaDeMercadoPago.external_reference = '42' // el pago de 10000 apunta a la fila de 20000
    await POST(pedido('9001'))
    expect(acreditaciones()).toEqual(NADA)
    expect(pagos.find((x) => x.id === 42)?.estado).toBe('pendiente')
    expect(pagos.find((x) => x.id === 41)?.estado).toBe('pendiente')
  })
})
