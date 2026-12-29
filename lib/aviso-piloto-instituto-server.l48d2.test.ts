import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-7 (revisión) · Los omitidos permanentes no gastan el tope, y la corrida corta por tiempo. */
const m = vi.hoisted(() => ({ sql: vi.fn(), enviar: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/email/enviar-server', () => ({ enviarMailAlDocente: m.enviar }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: async () => true }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { correrAvisoDelPilotoDelInstituto } from './aviso-piloto-instituto-server'

const ENV = { MAESTRIA_MAILS_ACTIVOS: '1', MAESTRIA_INSTITUCIONES: '1', MAESTRIA_INSTITUCIONES_CURSOS: '1', MAESTRIA_PILOTO_GRATIS_HASTA: '2027-03-15', MAESTRIA_MAILS_TOPE_CORRIDA: '2' }
const AHORA = new Date('2027-03-01T10:00:00-03:00')
const docentes = (n: number) => Array.from({ length: n }, (_, i) => ({ docente_id: `eqa-l48d2-${i}` }))

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockResolvedValue(docentes(6))
})

describe('el tope de la corrida', () => {
  it('cuenta solo lo que llega a Resend: enviados y errores', async () => {
    const respuestas = [
      { estado: 'omitido', motivo: 'baja_total' },
      { estado: 'omitido', motivo: 'email_sin_verificar' },
      { estado: 'omitido', motivo: 'destinatario_no_permitido' },
      { estado: 'error', motivo: 'error_resend' },
      { estado: 'enviado' },
      { estado: 'enviado' },
    ]
    m.enviar.mockImplementation(async () => respuestas[m.enviar.mock.calls.length - 1])
    expect(await correrAvisoDelPilotoDelInstituto(AHORA, ENV)).toEqual({ enviados: 1, omitidos: 3, errores: 1 })
    expect(m.enviar).toHaveBeenCalledTimes(5)
  })
})

describe('el presupuesto de tiempo', () => {
  it('no empieza otro envío pasada la hora de corte', async () => {
    let ahora = 1000
    m.enviar.mockImplementation(async () => {
      ahora += 10_000
      return { estado: 'omitido', motivo: 'baja_total' }
    })
    await correrAvisoDelPilotoDelInstituto(AHORA, ENV, { reloj: () => ahora, hasta: 25_000 })
    expect(m.enviar).toHaveBeenCalledTimes(3)
  })
})
