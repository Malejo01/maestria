import { afterEach, describe, expect, it, vi } from 'vitest'

const { sqlMock } = vi.hoisted(() => ({ sqlMock: vi.fn(async () => [{ id: 1 }]) }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { POST } from './route'

const pedido = (autorizacion?: string) => new Request('http://x/api/teacher/programs/cleanup-temp', { method: 'POST', headers: autorizacion ? { authorization: autorizacion } : {} })
afterEach(() => {
  vi.unstubAllEnvs()
  sqlMock.mockClear()
})

describe('LS375 · cleanup-temp exige el secreto del cron', () => {
  it.each([undefined, 'Bearer otro', 'Bearer', 'Bearer undefined', 'bearer secreto'])('«%s»: 401 sin tocar la base', async (cabecera) => {
    vi.stubEnv('CRON_SECRET', 'secreto')
    expect((await POST(pedido(cabecera))).status).toBe(401)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('sin CRON_SECRET cargada, «Bearer undefined» tampoco entra', async () => {
    vi.stubEnv('CRON_SECRET', '')
    expect((await POST(pedido('Bearer undefined'))).status).toBe(401)
    expect((await POST(pedido('Bearer '))).status).toBe(401)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('con el secreto, corre', async () => {
    vi.stubEnv('CRON_SECRET', 'secreto')
    expect((await POST(pedido('Bearer secreto'))).status).toBe(200)
    expect(sqlMock).toHaveBeenCalled()
  })
})
