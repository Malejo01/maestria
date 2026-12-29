import { describe, expect, it, vi } from 'vitest'

/** L54 · La materia que la unión de dos invitadas dejó archivada también entra en el mapa de borradores del traspaso. */
const m = vi.hoisted(() => ({ textos: [] as string[] }))
vi.mock('@/lib/db', () => ({
  sql: Object.assign(
    (s: TemplateStringsArray) => {
      const texto = s.join('?').replace(/\s+/g, ' ')
      m.textos.push(texto)
      return Promise.resolve(texto.includes('FROM users g') ? [{ id: 'guest_b', claimed_by_user_id: null }] : [])
    },
    { transaction: async () => [[], [], [], [], [], [], [{ n: 0, materias: null }], []] },
  ),
}))
vi.mock('@/lib/racha-server', () => ({ pasarRachaDeInvitado: vi.fn() }))
vi.mock('@/lib/destinatario-server', () => ({ consultasDelTraspasoDeInvitado: () => [], destinatarioDisponible: async () => false, traspasarDeInvitadoACuenta: vi.fn() }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => false }))
vi.mock('@/lib/cursos-institucion-server', () => ({ tieneLa076: async () => false }))
vi.mock('@/lib/valvulas-institucion', () => ({ tieneLa079: async () => false }))
vi.mock('@/lib/programas-compartidos-banco-server', () => ({ tieneLa080: async () => false }))
vi.mock('@/lib/resultados-de-examen-server', () => ({ tieneLa082: async () => false }))
vi.mock('@/lib/contexto-alumno-server', () => ({ escribirContextoDelAlumno: vi.fn() }))

import { reclamarInvitado } from './reclamar-invitado-server'

describe('L54 · reclamarInvitado.materias', () => {
  it('mapea también las archivadas del invitado, a la activa de la cuenta o, si no tiene, a la activa del invitado', async () => {
    await reclamarInvitado('c1', 'guest_b', null)
    const consulta = m.textos.find((t) => t.includes('json_object_agg'))!
    expect(consulta).not.toContain("g.status = 'active'")
    expect(consulta).toContain('e.id <> g.id')
    expect(consulta).toMatch(/e\.user_id = \? OR \(e\.user_id = \? AND NOT EXISTS/)
  })
})
