import { describe, expect, it, vi } from 'vitest'

/** L48-7 (revisión) · El cron le da al aviso del piloto lo que queda de la función (300 s), no un presupuesto nuevo. */
const m = vi.hoisted(() => ({ aviso: vi.fn(async (..._a: unknown[]) => ({ enviados: 0, omitidos: 0, errores: 0 })) }))
vi.mock('@/lib/aviso-piloto-instituto-server', () => ({ correrAvisoDelPilotoDelInstituto: m.aviso }))
vi.mock('@/lib/email/enviar-server', () => ({ produccionRealAhora: async () => true }))
vi.mock('@/lib/mails-bienvenida-server', () => ({ correrMailsDelDocente: async () => ({}), LIMITE_DE_LA_CORRIDA_MS: 240_000 }))
vi.mock('@/lib/pedido-de-materia-server', () => ({ barrerEmailsViejosDelAviso: async () => 0 }))
vi.mock('@/lib/gasto-ia-alerta-server', () => ({ correrLaAlertaDeGasto: async () => ({ estado: 'apagada', enviados: 0 }) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { GET, maxDuration } from './route'

describe('GET /api/cron/mails-docente', () => {
  it('pasa la hora de corte del aviso, antes del límite de la función', async () => {
    vi.stubEnv('CRON_SECRET', 's')
    const antes = Date.now()
    await GET(new Request('https://ejemplo.test/x', { headers: { authorization: 'Bearer s' } }))
    const { hasta } = m.aviso.mock.calls[0][2] as { hasta: number }
    expect(hasta).toBeGreaterThanOrEqual(antes + 240_000)
    expect(hasta).toBeLessThanOrEqual(Date.now() + (maxDuration - 25) * 1000)
    vi.unstubAllEnvs()
  })
})
