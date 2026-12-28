import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * L32-b (C471) · Los pagos sin persona: con la 086, borrar una cuenta deja el pago con `user_id` NULL. Si Mercado Pago lo aprueba
 * después, no se acredita nada, no hay hito ni Meta, queda aprobado (no se reintenta) y se avisa para devolverlo a mano.
 */
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  acreditarPlan: vi.fn(),
  marcarFundadora: vi.fn(),
  registrarUso: vi.fn(),
  acreditarPase: vi.fn(),
  acreditarPaseHasta: vi.fn(),
  acreditarPaseDelInstituto: vi.fn(),
  marcarHitoDespues: vi.fn(),
  enviarEventoDeHito: vi.fn(),
  premiarReferidos: vi.fn(),
  captureRouteFailure: vi.fn(),
  consultarPago: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan: m.acreditarPlan, marcarFundadora: m.marcarFundadora }))
vi.mock('@/lib/codigos-descuento-server', () => ({ registrarUso: m.registrarUso, buscarCodigo: vi.fn(), liberarUso: vi.fn(), reservarUso: vi.fn() }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPase: m.acreditarPase, acreditarPaseHasta: m.acreditarPaseHasta, acreditarPaseDelInstituto: m.acreditarPaseDelInstituto }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: m.marcarHitoDespues }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: m.enviarEventoDeHito }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos: m.premiarReferidos, validarCodigoDeReferido: vi.fn() }))
vi.mock('@/lib/respaldo-server', () => ({ estadoDelRespaldo: vi.fn() }))
vi.mock('@/lib/mercadopago', () => ({ consultarPago: m.consultarPago, crearPreferencia: vi.fn(), esDePrueba: vi.fn() }))

import { pagosRecientes, procesarNotificacion } from './pagos-server'
import { pagosARevisar, pagosParaDevolver } from './salud-server'
import { PAGAR } from './textos'

type Fila = Record<string, unknown> & { estado: string }
let fila: Fila
/** Las escrituras sobre `pagos`, para ver qué sentencia marcó qué. */
let escrituras: string[]

/** La fila como la ve Postgres: el `CASE` que marca al aprobar y los `WHERE` de la devolución. */
const simular = () =>
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('UPDATE pagos')) escrituras.push(q)
    const detalle = () => fila.detalle as Record<string, unknown>
    if (q.includes("SET estado = 'aprobado'")) {
      if (fila.estado === 'aprobado') return []
      fila.estado = 'aprobado'
      fila.mp_payment_id = v[0]
      if (/CASE WHEN user_id IS NULL/.test(q) && q.includes('"sin_persona": true') && fila.user_id === null) fila.detalle = { ...detalle(), sin_persona: true }
      return [{ ...fila }]
    }
    if (q.includes('"devuelto": true')) {
      if (detalle().sin_persona !== true || fila.mp_payment_id !== v[1]) return []
      fila.detalle = { ...detalle(), devuelto: true }
      return [{ id: fila.id }]
    }
    if (q.includes('SET estado = ?')) {
      if (fila.estado !== 'aprobado') fila.estado = String(v[0])
      return []
    }
    if (q.includes('SELECT mp_payment_id')) return fila.estado === 'aprobado' ? [{ mp_payment_id: fila.mp_payment_id, sin_persona: detalle().sin_persona === true }] : []
    if (q.includes('SELECT plan_vence_el')) return [{ plan_vence_el: null, plan_notas: null }]
    return []
  })

const llega = (status: string, id = '9001') => m.consultarPago.mockResolvedValue({ id, status, externalReference: '41', monto: 10000, moneda: 'ARS' })
const operaciones = () => m.captureRouteFailure.mock.calls.map((c) => c[1].operation)

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  fila = { id: 41, user_id: null, plan: 'particular', forma: 'mensual', cantidad: 1, monto: 10000, codigo_id: 7, detalle: { dias: 30, fundadora: true }, estado: 'pendiente' }
  escrituras = []
  llega('approved')
  m.acreditarPase.mockResolvedValue(true)
  simular()
})
afterEach(() => vi.unstubAllEnvs())

const nadaAcreditado = () => {
  for (const f of [m.acreditarPlan, m.acreditarPase, m.acreditarPaseHasta, m.acreditarPaseDelInstituto, m.marcarFundadora, m.registrarUso, m.premiarReferidos, m.marcarHitoDespues, m.enviarEventoDeHito]) {
    expect(f).not.toHaveBeenCalled()
  }
}

describe('L32-b · webhook con un pago sin persona', () => {
  it.each(['particular', 'aula', 'pase_alumno'])('%s: no acredita, no marca el hito ni manda a Meta, y queda aprobado', async (plan) => {
    fila.plan = plan
    fila.detalle = { dias: 30, fundadora: true, materia: 57 }
    expect(await procesarNotificacion('9001')).toBe('sin_persona')
    nadaAcreditado()
    expect(fila.estado).toBe('aprobado')
    expect(fila.detalle).toMatchObject({ sin_persona: true })
  })

  it('la marca va en el mismo UPDATE que aprueba: no hay una segunda escritura que pueda fallar', async () => {
    await procesarNotificacion('9001')
    expect(escrituras).toHaveLength(1)
    expect(escrituras[0]).toMatch(/SET estado = 'aprobado'[\s\S]*CASE WHEN user_id IS NULL[\s\S]*sin_persona/)
  })

  it('avisa una vez, solo con el id del pago', async () => {
    await procesarNotificacion('9001')
    expect(m.captureRouteFailure).toHaveBeenCalledTimes(1)
    const [error, contexto] = m.captureRouteFailure.mock.calls[0]
    expect((error as Error).message).toBe('Pago 41: aprobado sin persona, hay que devolverlo a mano')
    expect(contexto).toEqual({ endpoint: '/api/pagos/mercadopago', operation: 'pagoSinPersona' })
  })

  it('el aviso repetido no vuelve a procesar ni a avisar', async () => {
    await procesarNotificacion('9001')
    expect(await procesarNotificacion('9001')).toBe('ya_estaba')
    expect(m.captureRouteFailure).toHaveBeenCalledTimes(1)
    nadaAcreditado()
  })

  it('con persona, todo igual: acredita, marca el hito y no hay marca ni aviso', async () => {
    fila.user_id = 'docente-de-prueba'
    expect(await procesarNotificacion('9001')).toBe('acreditado')
    expect(m.acreditarPlan).toHaveBeenCalledTimes(1)
    expect(m.marcarHitoDespues).toHaveBeenCalledWith('docente-de-prueba', 'primer_pago', undefined, expect.any(Function))
    expect(fila.detalle).not.toHaveProperty('sin_persona')
    expect(escrituras).toHaveLength(1)
    expect(m.captureRouteFailure).not.toHaveBeenCalled()
  })
})

describe('L32-c · la devolución de un pago sin persona', () => {
  const aprobarYLimpiar = async () => {
    await procesarNotificacion('9001')
    m.captureRouteFailure.mockClear()
  }

  it.each(['refunded', 'cancelled', 'charged_back'])('%s: lo marca devuelto y no avisa como «acreditado»', async (status) => {
    await aprobarYLimpiar()
    llega(status)
    expect(await procesarNotificacion('9001')).toBe('rechazado')
    expect(fila.detalle).toMatchObject({ sin_persona: true, devuelto: true })
    expect(fila.estado).toBe('aprobado')
    expect(m.captureRouteFailure).not.toHaveBeenCalled()
    nadaAcreditado()
  })

  it('la devolución de OTRO pago de la misma fila no da por devuelto el primero, ni lo llama acreditado', async () => {
    await aprobarYLimpiar()
    llega('refunded', '9002')
    await procesarNotificacion('9002')
    expect(fila.detalle).not.toHaveProperty('devuelto')
    expect(m.captureRouteFailure).not.toHaveBeenCalled()
  })

  it('un segundo pago aprobado de la misma fila se avisa sin decir que se acreditó', async () => {
    await aprobarYLimpiar()
    llega('approved', '9002')
    expect(await procesarNotificacion('9002')).toBe('ya_estaba')
    expect(operaciones()).toEqual(['pagoDuplicado'])
    const [error] = m.captureRouteFailure.mock.calls[0]
    expect((error as Error).message).toBe('Pago 41 (sin persona, cobrado con el pago de Mercado Pago 9001): llegó otro pago aprobado, 9002')
  })

  it('con persona, el reembolso de un acreditado avisa como siempre y no marca nada', async () => {
    fila.user_id = 'docente-de-prueba'
    await aprobarYLimpiar()
    llega('refunded')
    await procesarNotificacion('9001')
    expect(operaciones()).toEqual(['reembolsoDeUnPagoAcreditado'])
    expect(fila.detalle).not.toHaveProperty('devuelto')
  })

  it('salud lista los que quedan para devolver, sin los devueltos', async () => {
    m.sql.mockResolvedValue([{ id: 41, monto: '10000', mp_payment_id: '9001' }])
    expect(await pagosParaDevolver()).toEqual([{ id: 41, docente: PAGAR.admin.cuentaBorrada, monto: 10000, mpPaymentId: '9001' }])
    const q = (m.sql.mock.calls[0][0] as string[]).join('?')
    expect(q).toContain("detalle ->> 'sin_persona' = 'true'")
    expect(q).toContain("detalle ->> 'devuelto' IS DISTINCT FROM 'true'")
  })

  it('sin la tabla de pagos no hay nada para devolver', async () => {
    m.sql.mockRejectedValue(Object.assign(new Error('relation "pagos" does not exist'), { code: '42P01' }))
    expect(await pagosParaDevolver()).toEqual([])
  })
})

describe('L32-b · los paneles del admin', () => {
  const base = { id: 41, monto: 10000, estado: 'aprobado', detalle: {}, codigo: null, revisar: null, creado_el: '2026-12-28T10:00:00Z', actualizado_el: '2026-12-28T10:00:00Z', acreditado_el: null }

  it('últimos pagos y salud muestran «Cuenta borrada» sin persona, y el nombre si la hay', async () => {
    m.sql.mockResolvedValue([{ ...base, docente: null }, { ...base, id: 42, docente: 'Docente de prueba' }])
    expect(PAGAR.admin.cuentaBorrada).toBe('Cuenta borrada')
    expect((await pagosRecientes()).map((p) => p.docente)).toEqual(['Cuenta borrada', 'Docente de prueba'])
    expect((await pagosARevisar())?.map((p) => p.docente)).toEqual(['Cuenta borrada', 'Docente de prueba'])
  })
})
