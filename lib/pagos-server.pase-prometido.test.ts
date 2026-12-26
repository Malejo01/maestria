import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * E13 (revisión) · Qué día queda escrito en el pase de una materia cuando llega el aviso de pago. Acá `autodidacta-server` es el de
 * verdad y la base es simulada (con el `GREATEST` del pase), así que se mira la fecha que queda, no a qué función se llamó.
 */
const m = vi.hoisted(() => ({ sql: vi.fn(), captureRouteFailure: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan: vi.fn(), marcarFundadora: vi.fn() }))
vi.mock('@/lib/codigos-descuento-server', () => ({ buscarCodigo: vi.fn(), reservarUso: vi.fn(), liberarUso: vi.fn(), registrarUso: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos: vi.fn(), validarCodigoDeReferido: vi.fn(async () => null) }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))

import { procesarNotificacion } from './pagos-server'

let materia: { activa: boolean; fechaExamen: string | null; paseHasta: string | null }
let detalle: Record<string, unknown>
let devueltoAPendiente: boolean

/** El aviso aprobado llega el `dia` (mediodía UTC, mismo día en Argentina). */
const avisar = (dia: string) => {
  vi.setSystemTime(new Date(`${dia}T15:00:00Z`))
  return procesarNotificacion('mp-1', vi.fn(async () => new Response(JSON.stringify({ id: 'mp-1', status: 'approved', external_reference: '77', transaction_amount: 1000, currency_id: 'ARS' }))))
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  materia = { activa: true, fechaExamen: null, paseHasta: null }
  detalle = { materia: 57, hasta: '2027-03-22' }
  devueltoAPendiente = false
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes("SET estado = 'aprobado', mp_payment_id")) return [{ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 1000, codigo_id: null, detalle }]
    if (q.includes("SET estado = 'pendiente', acreditado_el = NULL")) {
      devueltoAPendiente = true
      return []
    }
    if (q.includes('SELECT id, subject_name, fecha_examen')) return materia.activa ? [{ id: 57, subject_name: 'Probabilidad', fecha_examen: materia.fechaExamen }] : []
    if (q.includes('SET pase_hasta = GREATEST')) {
      if (!materia.activa) return []
      const nuevo = String(v[0])
      if (!materia.paseHasta || materia.paseHasta < nuevo) materia.paseHasta = nuevo
      return [{ id: 57 }]
    }
    return []
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('pase sin turno: queda la mayor entre la fecha prometida y la calculada al acreditar', () => {
  it.each(['abc', '2027-3-22', '2027-02-30', ''])('con un `hasta` mal formado («%s») acredita como antes: hoy + 7', async (hasta) => {
    detalle = { materia: 57, hasta }
    expect(await avisar('2027-03-05')).toBe('acreditado')
    expect(materia.paseHasta).toBe('2027-03-12')
    expect(devueltoAPendiente).toBe(false)
  })

  it('el aviso llega el día 7, sin fecha de examen: hoy + 7, no el día que vence', async () => {
    detalle = { materia: 57, hasta: '2027-03-12' }
    await avisar('2027-03-12')
    expect(materia.paseHasta).toBe('2027-03-19')
  })

  it('examen pospuesto entre el pago y el aviso: nuevo examen + 7', async () => {
    materia.fechaExamen = '2027-04-10'
    await avisar('2027-03-05')
    expect(materia.paseHasta).toBe('2027-04-17')
  })

  it('examen adelantado: la fecha prometida', async () => {
    materia.fechaExamen = '2027-03-08'
    await avisar('2027-03-05')
    expect(materia.paseHasta).toBe('2027-03-22')
  })

  it('aviso después de la fecha prometida: no queda vencido y se avisa', async () => {
    await avisar('2027-04-01')
    expect(materia.paseHasta).toBe('2027-04-08')
    expect(m.captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'paseVencidoAlAcreditar' }))
  })

  it.each(['2027-03-22', '2027-03-01'])('mesa_materia sin turno con la materia inactiva (hasta %s): el pago queda pendiente', async (hasta) => {
    detalle = { alcance: 'mesa_materia', materia: 57, hasta }
    materia.activa = false
    await expect(avisar('2027-03-05')).rejects.toThrow('no se pudo acreditar el pase')
    expect(devueltoAPendiente).toBe(true)
  })

  it('con turno no cambia: la fecha del turno, aunque el examen sea después', async () => {
    detalle = { alcance: 'mesa_materia', turno: 'Mesa de marzo', materia: 57, hasta: '2027-03-12' }
    materia.fechaExamen = '2027-04-10'
    await avisar('2027-03-05')
    expect(materia.paseHasta).toBe('2027-03-12')
  })
})
