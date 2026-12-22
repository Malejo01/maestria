import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  entorno: 'production' as string | null,
  captura: vi.fn(),
  barrer: vi.fn(async () => 0),
  correr: vi.fn(async (_ahora: Date) => ({ bienvenida_2: { enviados: 1, omitidos: 0, errores: 0 } })),
}))

vi.mock('@/lib/email/enviar-server', () => ({ produccionRealAhora: vi.fn(async () => m.entorno === 'production') }))
vi.mock('@/lib/mails-bienvenida-server', () => ({ correrMailsDelDocente: m.correr }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ barrerEmailsViejosDelAviso: m.barrer }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: m.captura }))

import { GET } from '@/app/api/cron/mails-docente/route'

const pedido = (autorizacion?: string, query = '') =>
  new Request(`https://ejemplo.test/api/cron/mails-docente${query}`, { headers: autorizacion ? { authorization: autorizacion } : {} })

beforeEach(() => {
  m.correr.mockClear()
  m.barrer.mockReset().mockResolvedValue(0)
  m.entorno = 'production'
  vi.stubEnv('CRON_SECRET', 'secreto-del-cron')
  vi.stubEnv('NODE_ENV', 'production')
})

describe('GET /api/cron/mails-docente', () => {
  it('401 sin secreto, con otro secreto o sin CRON_SECRET cargada', async () => {
    expect((await GET(pedido())).status).toBe(401)
    expect((await GET(pedido('Bearer otro'))).status).toBe(401)
    vi.stubEnv('CRON_SECRET', '')
    expect((await GET(pedido('Bearer '))).status).toBe(401)
    expect(m.correr).not.toHaveBeenCalled()
  })

  it('con el secreto corre y devuelve el resumen', async () => {
    const res = await GET(pedido('Bearer secreto-del-cron'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, bienvenida_2: { enviados: 1 } })
  })

  it('?ahora se ignora en producción real', async () => {
    const antes = Date.now()
    await GET(pedido('Bearer secreto-del-cron', '?ahora=2030-01-01T00:00:00Z'))
    const usado = m.correr.mock.calls[0][0] as Date
    expect(usado.getTime()).toBeGreaterThanOrEqual(antes)
    expect(usado.getUTCFullYear()).not.toBe(2030)
  })

  it('?ahora se acepta en staging', async () => {
    m.entorno = 'staging'
    await GET(pedido('Bearer secreto-del-cron', '?ahora=2030-01-01T00:00:00Z'))
    expect((m.correr.mock.calls[0][0] as Date).toISOString()).toBe('2030-01-01T00:00:00.000Z')
  })

  it('si algo falla responde 500 sin lanzar', async () => {
    m.correr.mockRejectedValueOnce(new Error('boom'))
    expect((await GET(pedido('Bearer secreto-del-cron'))).status).toBe(500)
  })
})

describe('LS375 · el corte por tiempo se ve en Sentry', () => {
  it('cortado por tiempo: 200 con el resumen y un aviso a Sentry', async () => {
    m.captura.mockClear()
    m.correr.mockResolvedValueOnce({ bienvenida_2: { enviados: 1, omitidos: 0, errores: 0 }, cortadoPorTiempo: true, revisados: 40 } as never)
    const res = await GET(pedido('Bearer secreto-del-cron'))
    expect(res.status).toBe(200)
    expect(m.captura).toHaveBeenCalledTimes(1)
    expect(m.captura.mock.calls[0][1]).toMatchObject({ operation: 'cortadoPorTiempo' })
  })

  it('sin corte no avisa', async () => {
    m.captura.mockClear()
    await GET(pedido('Bearer secreto-del-cron'))
    expect(m.captura).not.toHaveBeenCalled()
  })
})

describe('GET /api/cron/mails-docente · el barrido de los emails del aviso (COM8b)', () => {
  it('6 · corre el barrido de los 90 días y cuenta lo que borró', async () => {
    m.barrer.mockResolvedValueOnce(3)
    const res = await GET(pedido('Bearer secreto-del-cron'))
    expect(m.barrer).toHaveBeenCalledTimes(1)
    expect(await res.json()).toMatchObject({ ok: true, avisos_de_pedido: { emailsBorrados: 3 } })
  })
  it('sin el secreto no barre', async () => {
    await GET(pedido())
    expect(m.barrer).not.toHaveBeenCalled()
  })
  it('si el barrido falla, los mails del docente siguen y la respuesta es la de siempre', async () => {
    m.barrer.mockRejectedValueOnce(new Error('base caída'))
    const res = await GET(pedido('Bearer secreto-del-cron'))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, bienvenida_2: { enviados: 1 } })
  })
  it('barre aunque los mails estén apagados: no depende de MAESTRIA_MAILS_ACTIVOS', async () => {
    vi.stubEnv('MAESTRIA_MAILS_ACTIVOS', '0')
    await GET(pedido('Bearer secreto-del-cron'))
    expect(m.barrer).toHaveBeenCalledTimes(1)
  })
})

