import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53-r2 · El reclamo dice qué materia del invitado quedó archivada y cuál es la de la cuenta. */
const m = vi.hoisted(() => ({ sql: vi.fn(), transaction: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: Object.assign((s: TemplateStringsArray) => m.sql(s.join('?')), { transaction: m.transaction }) }))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: vi.fn() }))
vi.mock('@/lib/destinatario-server', () => ({ consultasDelTraspasoDeInvitado: () => [], destinatarioDisponible: async () => false, traspasarDeInvitadoACuenta: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => false }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => false }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa079: async () => false }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: async () => false }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ tieneLa082: async () => false }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))

import { reclamarInvitado } from './reclamar-invitado-server'

let conteo: unknown
beforeEach(() => {
  conteo = { n: 0, materias: null }
  m.transaction.mockImplementation(async () => [[], [], [], [], [], [], [conteo], []])
  m.sql.mockImplementation(async (texto: string) => {
    if (texto.includes('FROM users g')) return [{ id: 'guest_a', claimed_by_user_id: null }]
    return []
  })
})

describe('L53-r2 · reclamarInvitado.materias', () => {
  it('con una materia repetida, el mapeo', async () => {
    conteo = { n: 1, materias: { '12': 7 } }
    expect(await reclamarInvitado('c1', 'guest_a', null)).toMatchObject({ claimed: true, materias: { '12': 7 } })
  })
  it('sin repetidas no viene', async () => {
    expect(await reclamarInvitado('c1', 'guest_a', null)).not.toHaveProperty('materias')
  })
})
