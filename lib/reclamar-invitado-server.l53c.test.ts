import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53 (C653): el traspaso dice cuántos resultados de «Me preparo solo» pasaron a la cuenta. Datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), tx: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign(m.sql, { transaction: m.tx }) }))
vi.mock('@/lib/destinatario-server', () => ({ traspasarDeInvitadoACuenta: vi.fn(), consultasDelTraspasoDeInvitado: () => [], destinatarioDisponible: async () => true }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => true }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => true }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa079: async () => true }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: async () => true }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ tieneLa082: async () => true }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: vi.fn() }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))

import { reclamarInvitado } from './reclamar-invitado-server'

const CONTAR = 'FROM autodidacta_resultados'
let sinTabla: boolean

beforeEach(() => {
  vi.clearAllMocks()
  sinTabla = false
  m.sql.mockImplementation((partes: TemplateStringsArray) => {
    const q = partes.join('?')
    const filas = q.includes('LEFT JOIN users s') ? [{ id: 'inv', claimed_by_user_id: null }] : q.includes(CONTAR) ? [{ n: 2 }] : []
    return Object.assign(q.includes(CONTAR) && sinTabla ? { then: (_ok: unknown, no: (e: unknown) => void) => no(Object.assign(new Error('x'), { code: '42P01' })) } : { then: (ok: (v: unknown) => void) => ok(filas) }, { q, filas })
  })
  m.tx.mockImplementation(async (qs: { filas: unknown[] }[]) => qs.map((q) => q.filas))
})

describe('reclamarInvitado · resultados movidos', () => {
  it('los cuenta antes de moverlos, dentro de la misma transacción', async () => {
    expect(await reclamarInvitado('cta', 'inv', null)).toMatchObject({ claimed: true, movedResults: 2 })
    expect((m.tx.mock.calls[0][0] as { q: string }[]).some((s) => s.q.includes(CONTAR))).toBe(true)
  })

  it.each([
    [false, 2],
    [true, 0],
  ])('por el camino de respaldo (sin la tabla: %s)', async (falta, esperado) => {
    sinTabla = falta
    m.tx.mockRejectedValue(Object.assign(new Error('x'), { code: '42P01' }))
    expect(await reclamarInvitado('cta', 'inv', null)).toMatchObject({ claimed: true, movedResults: esperado })
  })
})
