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
import { pagosARevisar } from './salud-server'
import { PAGAR } from './textos'

type Fila = Record<string, unknown> & { estado: string }
let fila: Fila
let marcas: string[]

const simular = () =>
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes("SET estado = 'aprobado'")) {
      if (fila.estado === 'aprobado') return []
      fila.estado = 'aprobado'
      return [fila]
    }
    if (q.includes('sin_persona')) {
      marcas.push(q)
      fila.detalle = { ...(fila.detalle as object), sin_persona: true }
      return []
    }
    if (q.includes('SELECT mp_payment_id')) return [{ mp_payment_id: '9001' }]
    if (q.includes('SELECT plan_vence_el')) return [{ plan_vence_el: null, plan_notas: null }]
    return []
  })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  fila = { id: 41, user_id: null, plan: 'particular', forma: 'mensual', cantidad: 1, monto: 10000, codigo_id: 7, detalle: { dias: 30, fundadora: true }, estado: 'pendiente' }
  marcas = []
  m.consultarPago.mockResolvedValue({ id: '9001', status: 'approved', externalReference: '41', monto: 10000, moneda: 'ARS' })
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
    expect(marcas).toHaveLength(1)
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

  it('si la marca `sin_persona` no se puede escribir, igual avisa y el pago queda procesado', async () => {
    const base = m.sql.getMockImplementation()!
    m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
      if (partes.join('?').includes('sin_persona')) throw new Error('sin base')
      return base(partes, ...v)
    })
    expect(await procesarNotificacion('9001')).toBe('sin_persona')
    expect(fila.estado).toBe('aprobado')
    expect(m.captureRouteFailure.mock.calls.map((c) => c[1].operation)).toEqual(['pagoSinPersona', 'marcarSinPersona'])
  })

  it('con persona, todo igual: acredita, marca el hito y no hay marca ni aviso', async () => {
    fila.user_id = 'docente-de-prueba'
    expect(await procesarNotificacion('9001')).toBe('acreditado')
    expect(m.acreditarPlan).toHaveBeenCalledTimes(1)
    expect(m.marcarHitoDespues).toHaveBeenCalledWith('docente-de-prueba', 'primer_pago', undefined, expect.any(Function))
    expect(marcas).toHaveLength(0)
    expect(m.captureRouteFailure).not.toHaveBeenCalled()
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
