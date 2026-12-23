import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * COM4c · Los tres pases del instituto: el cobro, el detalle, la acreditación y el canje. Todo con `fetch` simulado (como BQ2): nunca
 * Mercado Pago. Montos inventados (1000, 2000 y 3000 de lista, 25 % de beneficio), no los de Mauro.
 */
const m = vi.hoisted(() => ({
  sql: vi.fn(),
  buscarCodigo: vi.fn(),
  reservarUso: vi.fn(),
  liberarUso: vi.fn(),
  registrarUso: vi.fn(),
  materiaEsDelInstituto: vi.fn(),
  leerCalendarioDeLaMateria: vi.fn(),
  acreditarPase: vi.fn(),
  acreditarPaseHasta: vi.fn(),
  acreditarPaseDelInstituto: vi.fn(),
  esDelPilotoGratis: vi.fn(),
  pasesVigentes: vi.fn(),
  materiaParaElPase: vi.fn(),
  captureRouteFailure: vi.fn(),
}))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/codigos-descuento-server', () => ({ buscarCodigo: m.buscarCodigo, reservarUso: m.reservarUso, liberarUso: m.liberarUso, registrarUso: m.registrarUso }))
vi.mock('@/lib/portal-institucion-server', () => ({ materiaDelUsuarioEsDeUnInstitutoActivo: m.materiaEsDelInstituto }))
vi.mock('@/lib/instituciones-calendario-server', () => ({ leerCalendarioDeLaMateria: m.leerCalendarioDeLaMateria }))
vi.mock('@/lib/autodidacta-server', () => ({ acreditarPase: m.acreditarPase, acreditarPaseHasta: m.acreditarPaseHasta, acreditarPaseDelInstituto: m.acreditarPaseDelInstituto, esDelPilotoGratis: m.esDelPilotoGratis, pasesVigentes: m.pasesVigentes, materiaParaElPase: m.materiaParaElPase }))
vi.mock('@/lib/planes-server', () => ({ acreditarPlan: vi.fn(), marcarFundadora: vi.fn() }))
vi.mock('@/lib/referidos-server', () => ({ premiarReferidos: vi.fn(), validarCodigoDeReferido: vi.fn(async () => null) }))
vi.mock('@/lib/meta-capi-hitos', () => ({ enviarEventoDeHito: vi.fn() }))
vi.mock('@/lib/hitos-server', () => ({ marcarHitoDespues: vi.fn() }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captureRouteFailure }))

import { iniciarCheckout, procesarNotificacion, resumenDelPago } from './pagos-server'
import { PAGAR as T } from './textos'
import type { AlcanceDelPase } from './pases-del-instituto'

const CALENDARIO = [
  { tipo: 'mesa', nombre: 'Mesa de marzo', desde: '2027-03-01', hasta: '2027-03-12' },
  { tipo: 'cuatrimestre', nombre: 'Primer cuatrimestre', desde: '2027-03-15', hasta: '2027-07-02' },
]
const pedido = (alcance?: AlcanceDelPase) => ({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: 57, ...(alcance ? { alcance } : {}) }) as const
const pagar = (alcance?: AlcanceDelPase, extra: { declaroAdulto?: boolean; texto?: string } = {}) =>
  iniciarCheckout({ userId: 'agus', email: null, pedido: pedido(alcance), textoDelCodigo: extra.texto ?? '', urlBase: 'http://localhost:3000', materia: 'Probabilidad', declaroAdulto: extra.declaroAdulto ?? true })
const codigo100 = { codigo: { id: 9, codigo: 'TODO-GRATIS', porcentaje: 100, aplica: 'pase_alumno', forma: 'pase', meses: null, usosMaximos: 50, usosHechos: 0, venceEl: null, fundadora: false, activo: true, nota: null }, primerUsoDeLaPersona: null }

let inserciones: { q: string; v: unknown[] }[]
let filaAprobada: Record<string, unknown> | null
const detalleInsertado = () => JSON.parse(String(inserciones[0].v.find((x) => typeof x === 'string' && x.startsWith('{'))))

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2027-03-05T15:00:00Z'))
  inserciones = []
  filaAprobada = null
  vi.stubEnv('MAESTRIA_PRECIO_PASE_MESA_MATERIA', '1000')
  vi.stubEnv('MAESTRIA_PRECIO_PASE_MESA_TODAS', '2000')
  vi.stubEnv('MAESTRIA_PRECIO_PASE_CUATRIMESTRAL', '3000')
  vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '')
  vi.stubEnv('MAESTRIA_DESCUENTO_INSTITUTO_PCT', '25')
  vi.stubEnv('MERCADOPAGO_ACCESS_TOKEN', 'TEST-token-simulado')
  m.materiaEsDelInstituto.mockResolvedValue(true)
  m.leerCalendarioDeLaMateria.mockResolvedValue({ institucionId: 3, conCalendario: true, calendario: CALENDARIO })
  m.buscarCodigo.mockResolvedValue(null)
  m.reservarUso.mockResolvedValue('nuevo')
  m.acreditarPase.mockResolvedValue(true)
  m.acreditarPaseHasta.mockResolvedValue(true)
  m.acreditarPaseDelInstituto.mockResolvedValue(true)
  m.esDelPilotoGratis.mockResolvedValue(false)
  m.pasesVigentes.mockResolvedValue({ deLaMateria: null, delInstituto: null })
  m.materiaParaElPase.mockResolvedValue({ id: 57, nombre: 'Probabilidad', fechaExamen: '2027-03-15' })
  m.sql.mockImplementation(async (partes: TemplateStringsArray, ...v: unknown[]) => {
    const q = partes.join('?')
    if (q.includes('INSERT INTO pagos')) {
      inserciones.push({ q, v })
      return [{ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 0, codigo_id: 9, detalle: JSON.parse(String(v.find((x) => typeof x === 'string' && x.startsWith('{')))) }]
    }
    if (q.includes("SET estado = 'aprobado', mp_payment_id")) {
      const fila = filaAprobada
      filaAprobada = null // el UPDATE condicionado: la segunda vez ya no devuelve nada
      return fila ? [fila] : []
    }
    return []
  })
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ id: 'pref-1', init_point: 'https://mp/real' }))))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('COM4c · el resumen de cada pase', () => {
  it('mesa_todas: lista 2000, con el 25 % 1500, la fecha límite del turno y su descripción', async () => {
    const r = await resumenDelPago('agus', pedido('mesa_todas'), '', 'Probabilidad')
    expect(r.cobro).toMatchObject({ montoLista: 2000, monto: 1500, alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12' })
    expect(r.cobro?.descripcion).toBe('Pase · Todas mis materias de esta mesa · hasta el 12/3/2027')
    expect(r.descuentoInstituto).toBe(25)
  })

  it('cuatrimestral toma el cuatrimestre del calendario', async () => {
    const r = await resumenDelPago('agus', pedido('cuatrimestral'), '', 'Probabilidad')
    expect(r.cobro).toMatchObject({ montoLista: 3000, monto: 2300, turno: 'Primer cuatrimestre', hasta: '2027-07-02' })
  })

  it('sin la 081 (calendario sin leer): mesa_todas y cuatrimestral son un pedido inválido, sin cobro', async () => {
    m.leerCalendarioDeLaMateria.mockResolvedValue({ institucionId: 3, conCalendario: false, calendario: [] })
    for (const alcance of ['mesa_todas', 'cuatrimestral'] as const) {
      const r = await resumenDelPago('agus', pedido(alcance), '', 'Probabilidad')
      expect(r.pedidoInvalido).toBe(true)
      expect(r.cobro).toBeNull()
    }
  })

  it('un alcance en una materia que no es del instituto: pedido inválido', async () => {
    m.materiaEsDelInstituto.mockResolvedValue(false)
    expect((await resumenDelPago('agus', pedido('mesa_materia'), '', 'Probabilidad')).pedidoInvalido).toBe(true)
  })

  it('E13 · mesa_materia sin turno: la descripción dice la fecha calculada con el examen de la materia', async () => {
    m.leerCalendarioDeLaMateria.mockResolvedValue({ institucionId: 3, conCalendario: true, calendario: [] })
    const r = await resumenDelPago('agus', pedido('mesa_materia'), '', 'Probabilidad')
    expect(r.cobro?.descripcion).toBe('Pase · Una materia por mesa · hasta el 22/3/2027 · Probabilidad')
    expect(r.cobro?.hasta).toBeUndefined()
    expect(m.materiaParaElPase).toHaveBeenCalledWith('agus', 57)
  })

  it('el código del 100 % no canjea los dos de todas las materias y dice por qué', async () => {
    m.buscarCodigo.mockResolvedValue(codigo100)
    for (const alcance of ['mesa_todas', 'cuatrimestral'] as const) {
      const r = await resumenDelPago('agus', pedido(alcance), 'todo-gratis', 'Probabilidad')
      expect(r.canje).toBe(false)
      expect(r.codigo).toMatchObject({ ok: false, motivo: T.canje.noSePuedeCanjear })
    }
    const una = await resumenDelPago('agus', pedido('mesa_materia'), 'todo-gratis', 'Probabilidad')
    expect(una.canje).toBe(true)
  })
})

describe('COM4c · iniciarCheckout', () => {
  it('mesa_todas escribe alcance, turno, hasta y el instituto en el detalle, y cobra 1500', async () => {
    const r = await pagar('mesa_todas')
    expect(r).toMatchObject({ ok: true, pagoId: 77 })
    expect(detalleInsertado()).toMatchObject({ alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', institucionId: 3, materia: 57, declaracionAdulto: true })
    // user, plan, forma, cantidad, monto_lista, monto
    expect(inserciones[0].v.slice(0, 6)).toEqual(['agus', 'pase_alumno', 'pase', 1, 2000, 1500])
    const preferencia = JSON.parse(String((vi.mocked(fetch).mock.calls[0][1] as { body: string }).body))
    expect(preferencia.items[0].unit_price).toBe(1500)
    expect(preferencia.items[0].title).toContain('hasta el 12/3/2027')
  })

  it('el pedido de siempre (sin alcance) no escribe nada del instituto ni consulta el calendario', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
    await pagar()
    expect(detalleInsertado().alcance).toBeUndefined()
    // La fecha prometida (examen + 7) sí se guarda: es la que se acredita.
    expect(detalleInsertado().hasta).toBe('2027-03-22')
    expect(m.leerCalendarioDeLaMateria).not.toHaveBeenCalled()
  })

  it('sin declaroAdulto da la declaración que falta en los tres alcances, sin fila ni preferencia', async () => {
    for (const alcance of ['mesa_materia', 'mesa_todas', 'cuatrimestral'] as const) {
      const r = await pagar(alcance, { declaroAdulto: false })
      expect(r).toEqual({ ok: false, error: T.declaracionFalta })
    }
    expect(inserciones).toHaveLength(0)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('sin la 081: mesa_todas y cuatrimestral dan pedidoInvalido y no escriben; mesa_materia sigue andando (sin fecha fija)', async () => {
    m.leerCalendarioDeLaMateria.mockResolvedValue({ institucionId: 3, conCalendario: false, calendario: [] })
    expect(await pagar('mesa_todas')).toEqual({ ok: false, error: T.pedidoInvalido })
    expect(await pagar('cuatrimestral')).toEqual({ ok: false, error: T.pedidoInvalido })
    expect(inserciones).toHaveLength(0)
    expect(await pagar('mesa_materia')).toMatchObject({ ok: true })
    expect(detalleInsertado().alcance).toBe('mesa_materia')
    // Sin turno no hay turno que anotar, pero sí la fecha que se prometió (examen + 7).
    expect(detalleInsertado().turno).toBeUndefined()
    expect(detalleInsertado().hasta).toBe('2027-03-22')
  })

  it('con la 081 pero sin turno que venga, los de todas no se cobran', async () => {
    m.leerCalendarioDeLaMateria.mockResolvedValue({ institucionId: 3, conCalendario: true, calendario: [] })
    expect(await pagar('mesa_todas')).toEqual({ ok: false, error: T.pedidoInvalido })
  })

  it('una materia que no es del instituto con un alcance: pedidoInvalido', async () => {
    m.materiaEsDelInstituto.mockResolvedValue(false)
    expect(await pagar('mesa_materia')).toEqual({ ok: false, error: T.pedidoInvalido })
    expect(inserciones).toHaveLength(0)
  })

  it('un código del 100 % canjea mesa_materia (con la fecha del turno) y no canjea los de todas', async () => {
    m.buscarCodigo.mockResolvedValue(codigo100)
    const una = await pagar('mesa_materia', { texto: 'todo-gratis' })
    expect(una).toMatchObject({ ok: true, canje: true })
    expect(m.reservarUso).toHaveBeenCalledTimes(1)
    expect(detalleInsertado()).toMatchObject({ canje: true, alcance: 'mesa_materia', hasta: '2027-03-12' })
    vi.clearAllMocks()
    m.buscarCodigo.mockResolvedValue(codigo100)
    inserciones = []
    for (const alcance of ['mesa_todas', 'cuatrimestral'] as const) {
      expect(await pagar(alcance, { texto: 'todo-gratis' })).toEqual({ ok: false, error: T.canje.noSePuedeCanjear })
    }
    expect(m.reservarUso).not.toHaveBeenCalled()
    expect(inserciones).toHaveLength(0)
  })
})

describe('COM4c · el webhook acredita según el alcance', () => {
  const aprobado = (id = 'mp-1', monto = 1500) => vi.fn(async () => new Response(JSON.stringify({ id, status: 'approved', external_reference: '77', transaction_amount: monto, currency_id: 'ARS' })))
  const pendiente = vi.fn(async () => new Response(JSON.stringify({ id: 'mp-1', status: 'pending', external_reference: '77', transaction_amount: 1500, currency_id: 'ARS' })))
  const fila = (detalle: Record<string, unknown>) => ({ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 1500, codigo_id: null, detalle })

  it('mesa_materia: la fecha del detalle, con acreditarPaseHasta (no la de examen + 7)', async () => {
    filaAprobada = fila({ alcance: 'mesa_materia', turno: 'Mesa de marzo', hasta: '2027-03-12', materia: 57 })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, '2027-03-12')
    expect(m.acreditarPase).not.toHaveBeenCalled()
  })

  // La fecha prometida al cobrar es la acreditada, aunque el examen cambie (o pase) antes del aviso.
  it.each([
    ['el pase de siempre', undefined],
    ['una materia por mesa sin turno', 'mesa_materia' as const],
  ])('%s: cambiar la fecha del examen entre el checkout y el aviso acredita la fecha prometida', async (_, alcance) => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '1000')
    vi.stubEnv('MAESTRIA_DESCUENTO_INSTITUTO_PCT', '')
    m.leerCalendarioDeLaMateria.mockResolvedValue({ institucionId: 3, conCalendario: true, calendario: [] })
    expect(await pagar(alcance)).toMatchObject({ ok: true })
    const detalle = detalleInsertado()
    expect(detalle.hasta).toBe('2027-03-22')
    expect(detalle.descripcion).toContain('hasta el 22/3/2027')
    // La alumna adelanta el examen antes de que llegue el aviso.
    m.materiaParaElPase.mockResolvedValue({ id: 57, nombre: 'Probabilidad', fechaExamen: '2027-03-06' })
    filaAprobada = { ...fila(detalle), monto: 1000 }
    expect(await procesarNotificacion('mp-1', aprobado('mp-1', 1000))).toBe('acreditado')
    expect(m.acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, '2027-03-22')
    expect(m.acreditarPase).not.toHaveBeenCalled()
  })

  it('un pago viejo de una materia por mesa sin `hasta` acredita como antes', async () => {
    filaAprobada = fila({ alcance: 'mesa_materia', materia: 57 })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPase).toHaveBeenCalledWith('agus', 57)
    expect(m.acreditarPaseHasta).not.toHaveBeenCalled()
  })

  it('el pase de siempre con fecha y sin materia de esa persona: se avisa y el pago no queda para reintentar (como antes)', async () => {
    m.acreditarPaseHasta.mockResolvedValue(false)
    filaAprobada = fila({ materia: 57, hasta: '2027-03-22' })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'paseSinMateria' }))
  })

  // Reloj de la suite: 5/3/2027. Un aviso que llega con la fecha prometida ya vencida no puede dejar sin pase a quien pagó.
  it.each([
    ['el pase de siempre', {}],
    ['una materia por mesa sin turno', { alcance: 'mesa_materia' }],
  ])('%s: sin turno y con la fecha ya vencida, acredita con acreditarPase (hoy + 7) y lo avisa', async (_, extra) => {
    filaAprobada = fila({ ...extra, materia: 57, hasta: '2027-03-04' })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPase).toHaveBeenCalledWith('agus', 57)
    expect(m.acreditarPaseHasta).not.toHaveBeenCalled()
    expect(m.captureRouteFailure).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: 'paseVencidoAlAcreditar' }))
  })

  it('el último día todavía no está vencido: acredita la fecha prometida', async () => {
    filaAprobada = fila({ materia: 57, hasta: '2027-03-05' })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, '2027-03-05')
    expect(m.acreditarPase).not.toHaveBeenCalled()
  })

  it('con turno y la fecha vencida, sigue la del turno', async () => {
    filaAprobada = fila({ alcance: 'mesa_materia', turno: 'Mesa de febrero', materia: 57, hasta: '2027-03-04' })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPaseHasta).toHaveBeenCalledWith('agus', 57, '2027-03-04')
    expect(m.acreditarPase).not.toHaveBeenCalled()
  })

  it('el pase de siempre sigue con acreditarPase', async () => {
    filaAprobada = fila({ materia: 57 })
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPase).toHaveBeenCalledWith('agus', 57)
    expect(m.acreditarPaseHasta).not.toHaveBeenCalled()
  })

  it('mesa_todas: una fila en pases_del_instituto, y una sola aunque el webhook llegue dos veces', async () => {
    const detalle = { alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', institucionId: 3, materia: 57 }
    filaAprobada = fila(detalle)
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('ya_estaba')
    expect(m.acreditarPaseDelInstituto).toHaveBeenCalledTimes(1)
    expect(m.acreditarPaseDelInstituto).toHaveBeenCalledWith({ userId: 'agus', institucionId: 3, alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', pagoId: 77 })
    expect(m.acreditarPaseHasta).not.toHaveBeenCalled()
  })

  it('si el pase del instituto no se pudo escribir, el pago queda para reintentar (no se pierde en silencio)', async () => {
    m.acreditarPaseDelInstituto.mockResolvedValue(false)
    filaAprobada = fila({ alcance: 'cuatrimestral', turno: 'Primer cuatrimestre', hasta: '2027-07-02', institucionId: 3, materia: 57 })
    await expect(procesarNotificacion('mp-1', aprobado())).rejects.toThrow()
    expect(m.sql.mock.calls.some((c) => c.slice(1).includes(JSON.stringify({ revisar: 'falloAlAcreditar' })))).toBe(true)
  })

  it('un pago en efectivo llega pendiente: no acredita; el approved de después sí', async () => {
    filaAprobada = fila({ alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', institucionId: 3, materia: 57 })
    expect(await procesarNotificacion('mp-1', pendiente)).toBe('pendiente')
    expect(m.acreditarPaseDelInstituto).not.toHaveBeenCalled()
    expect(await procesarNotificacion('mp-1', aprobado())).toBe('acreditado')
    expect(m.acreditarPaseDelInstituto).toHaveBeenCalledTimes(1)
  })
})

describe('COM4c · Mercado Pago sigue sin limitar medios de pago', () => {
  it('lib/mercadopago.ts no manda payment_methods: si alguien lo cambia, que sea una decisión (C283)', () => {
    const fuente = readFileSync(join(__dirname, 'mercadopago.ts'), 'utf-8')
      .split('\n')
      .map((l) => l.replace(/\/\/.*/, ''))
      .join('\n')
      .replace(/\/\*[\s\S]*?\*\//g, '')
    expect(fuente).not.toMatch(/payment_methods|excluded_payment|not_allowed_types|installments/)
  })
})

describe('COM4c (revisión) · no se cobra lo que ya es gratis ni lo que ya se tiene', () => {
  it('durante el piloto, un pedido con alcance da yaEsGratis en el checkout y en el resumen, sin fila ni preferencia', async () => {
    m.esDelPilotoGratis.mockResolvedValue(true)
    expect(await pagar('mesa_todas')).toEqual({ ok: false, error: T.yaEsGratis })
    expect(inserciones).toHaveLength(0)
    expect(fetch).not.toHaveBeenCalled()
    const r = await resumenDelPago('agus', pedido('mesa_materia'), '', 'Probabilidad')
    expect(r).toMatchObject({ pedidoInvalido: true, error: T.yaEsGratis, cobro: null })
  })

  it('con un pase del instituto que llega hasta el fin del turno, ningún alcance se cobra de nuevo', async () => {
    m.pasesVigentes.mockResolvedValue({ deLaMateria: null, delInstituto: '2027-03-12' })
    for (const alcance of ['mesa_materia', 'mesa_todas'] as const) {
      expect(await pagar(alcance)).toEqual({ ok: false, error: T.yaTenesElPase })
    }
    expect(inserciones).toHaveLength(0)
  })

  it('un pase de la materia cubre mesa_materia pero no los de todas', async () => {
    m.pasesVigentes.mockResolvedValue({ deLaMateria: '2027-03-12', delInstituto: null })
    expect(await pagar('mesa_materia')).toEqual({ ok: false, error: T.yaTenesElPase })
    expect(await pagar('mesa_todas')).toMatchObject({ ok: true })
  })

  it('un pase que vence antes del fin del turno que se compraría no lo cubre (el cuatrimestral sigue a la venta)', async () => {
    m.pasesVigentes.mockResolvedValue({ deLaMateria: null, delInstituto: '2027-03-12' })
    expect(await pagar('cuatrimestral')).toMatchObject({ ok: true })
  })

  it('el pedido sin alcance no consulta piloto ni pases (deuda anotada)', async () => {
    vi.stubEnv('MAESTRIA_PRECIO_PASE_ALUMNO', '6000')
    m.esDelPilotoGratis.mockResolvedValue(true)
    expect(await pagar()).toMatchObject({ ok: true })
    expect(m.esDelPilotoGratis).not.toHaveBeenCalled()
  })

  it('el contexto se arma antes de validar el código: un pedido inválido no gasta la consulta del código', async () => {
    m.materiaEsDelInstituto.mockResolvedValue(false)
    await resumenDelPago('agus', pedido('mesa_todas'), 'codigo-x', 'Probabilidad')
    expect(m.buscarCodigo).not.toHaveBeenCalled()
  })
})

describe('COM4c (revisión) · el webhook', () => {
  const fila = (detalle: Record<string, unknown>) => ({ id: 77, user_id: 'agus', plan: 'pase_alumno', forma: 'pase', cantidad: 1, monto: 1500, codigo_id: null, detalle })
  const aprobado = vi.fn(async () => new Response(JSON.stringify({ id: 'mp-1', status: 'approved', external_reference: '77', transaction_amount: 1500, currency_id: 'ARS' })))

  it('mesa_materia sin poder acreditar lanza (el pago queda pendiente con revisar)', async () => {
    m.acreditarPaseHasta.mockResolvedValue(false)
    filaAprobada = fila({ alcance: 'mesa_materia', turno: 'Mesa de marzo', hasta: '2027-03-12', materia: 57 })
    await expect(procesarNotificacion('mp-1', aprobado)).rejects.toThrow()
    expect(m.sql.mock.calls.some((c) => c.slice(1).includes(JSON.stringify({ revisar: 'falloAlAcreditar' })))).toBe(true)
  })

  it('llega después del hasta: se acredita igual y se avisa con una operación propia, sin datos de la persona', async () => {
    vi.setSystemTime(new Date('2027-03-20T15:00:00Z'))
    filaAprobada = fila({ alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', institucionId: 3, materia: 57 })
    expect(await procesarNotificacion('mp-1', aprobado)).toBe('acreditado')
    expect(m.acreditarPaseDelInstituto).toHaveBeenCalledTimes(1)
    const aviso = m.captureRouteFailure.mock.calls.find((c) => (c[1] as { operation?: string }).operation === 'paseVencidoAlAcreditar')
    expect(aviso).toBeTruthy()
    expect(JSON.stringify(aviso)).not.toContain('agus')
  })

  it('con el hasta todavía vigente no avisa', async () => {
    filaAprobada = fila({ alcance: 'mesa_todas', turno: 'Mesa de marzo', hasta: '2027-03-12', institucionId: 3, materia: 57 })
    await procesarNotificacion('mp-1', aprobado)
    expect(m.captureRouteFailure.mock.calls.some((c) => (c[1] as { operation?: string }).operation === 'paseVencidoAlAcreditar')).toBe(false)
  })
})
