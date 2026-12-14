import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ gasto: vi.fn(), usuarios: [] as { id: string; email: string }[], reservar: vi.fn(), cerrar: vi.fn(), tiene054: true, acepta: true, produccion: true }))
vi.mock('@/lib/db', () => ({ sql: vi.fn(async () => m.usuarios) }))
vi.mock('@/lib/gasto-ia-server', () => ({ gastoDeAyer: m.gasto, diaDeAyer: () => '2026-12-06' }))
vi.mock('@/lib/email/enviar-server', () => ({ produccionRealAhora: async () => m.produccion, ESPERA_MAXIMA_A_RESEND_MS: 20_000 }))
vi.mock('@/lib/email/registro-server', () => ({ reservarEnvio: m.reservar, cerrarEnvio: m.cerrar }))
vi.mock('@/lib/email/preferencias-server', () => ({ tieneLa054: async () => m.tiene054 }))
vi.mock('@/lib/email/tipos-server', () => ({ elCheckAceptaElTipo: async () => m.acepta }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { correrLaAlertaDeGasto } from './gasto-ia-alerta-server'

const ENV = { MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_MAIL_ALERTA_GASTO: '1', AUTH_RESEND_KEY: 'k', AUTH_EMAIL_FROM: 'a@x.test', ADMIN_EMAILS: 'admin@x.test' }
const ahora = new Date('2026-12-07T13:00:00Z')
const gasto = (total: number) => ({ dia: '2026-12-07', total, porUso: [], docentes: [] })
const fetchOk = () => vi.fn(async () => new Response(JSON.stringify({ id: 'r1' }), { status: 200 })) as unknown as typeof fetch

beforeEach(() => {
  m.gasto.mockReset().mockResolvedValue(gasto(3))
  m.usuarios = [{ id: 'u1', email: 'admin@x.test' }]
  m.reservar.mockReset().mockResolvedValue(10)
  m.cerrar.mockReset().mockResolvedValue(undefined)
  m.tiene054 = true
  m.acepta = true
  m.produccion = true
})

describe('la alerta diaria de gasto', () => {
  it('sin MAESTRIA_MAILS_ACTIVOS o sin la variable del tipo no lee ni manda nada', async () => {
    const f = fetchOk()
    for (const env of [{ ...ENV, MAESTRIA_MAILS_ACTIVOS: '0' }, { ...ENV, MAESTRIA_MAIL_ALERTA_GASTO: undefined }]) {
      expect((await correrLaAlertaDeGasto(ahora, env, f)).estado).toBe('apagada')
    }
    expect(m.gasto).not.toHaveBeenCalled()
    expect(f).not.toHaveBeenCalled()
  })
  it('bajo el umbral no manda', async () => {
    m.gasto.mockResolvedValue(gasto(1.5))
    const f = fetchOk()
    expect(await correrLaAlertaDeGasto(ahora, ENV, f)).toMatchObject({ estado: 'bajo_el_umbral', enviados: 0 })
    expect(f).not.toHaveBeenCalled()
  })
  it('sobre el umbral manda un mail a cada admin, con la clave del día', async () => {
    const f = fetchOk()
    expect(await correrLaAlertaDeGasto(ahora, ENV, f)).toMatchObject({ estado: 'enviada', enviados: 1 })
    expect(m.reservar).toHaveBeenCalledWith('u1', 'alerta_gasto', '2026-12-06')
    const cuerpo = JSON.parse((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].body)
    expect(cuerpo.to).toEqual(['admin@x.test'])
    expect(m.cerrar).toHaveBeenCalledWith(10, { estado: 'enviado', resendId: 'r1' })
  })
  it('LS375 · la llamada a Resend lleva un corte de tiempo (un Resend que no contesta no cuelga el cron)', async () => {
    const f = fetchOk()
    await correrLaAlertaDeGasto(ahora, ENV, f)
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })
  it('uno por día: si la reserva dice que ya se mandó, no vuelve a mandar', async () => {
    m.reservar.mockResolvedValue(null)
    const f = fetchOk()
    expect(await correrLaAlertaDeGasto(ahora, ENV, f)).toMatchObject({ estado: 'enviada', enviados: 0 })
    expect(f).not.toHaveBeenCalled()
  })
  it('sin la 054 o sin la 065 espera (válvula)', async () => {
    m.acepta = false
    expect((await correrLaAlertaDeGasto(ahora, ENV, fetchOk())).estado).toBe('sin_migracion')
    m.acepta = true
    m.tiene054 = false
    expect((await correrLaAlertaDeGasto(ahora, ENV, fetchOk())).estado).toBe('sin_migracion')
  })
  it('sin ADMIN_EMAILS no hay destinatarios', async () => {
    expect((await correrLaAlertaDeGasto(ahora, { ...ENV, ADMIN_EMAILS: '' }, fetchOk())).estado).toBe('sin_destinatarios')
  })
  it('si Resend rechaza, anota el error y no lanza', async () => {
    const f = vi.fn(async () => new Response('x', { status: 500 })) as unknown as typeof fetch
    expect(await correrLaAlertaDeGasto(ahora, ENV, f)).toMatchObject({ estado: 'enviada', enviados: 0 })
    expect(m.cerrar).toHaveBeenCalledWith(10, { estado: 'error', motivo: 'resend_500' })
  })
  it('si la lectura rompe, devuelve error sin lanzar', async () => {
    m.gasto.mockRejectedValue(new Error('caída'))
    expect((await correrLaAlertaDeGasto(ahora, ENV, fetchOk())).estado).toBe('error')
  })
  it('fuera de producción real, sólo a ADMIN_EMAILS (un usuario que no está en la lista no recibe)', async () => {
    m.produccion = false
    m.usuarios = [{ id: 'u1', email: 'admin@x.test' }, { id: 'u2', email: 'otro@x.test' }]
    const f = fetchOk()
    expect((await correrLaAlertaDeGasto(ahora, ENV, f)).enviados).toBe(1)
    expect(m.reservar).toHaveBeenCalledTimes(1)
  })
})
