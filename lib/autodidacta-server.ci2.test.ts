import { beforeEach, describe, expect, it, vi } from 'vitest'

/** CI2 · «Listo por hoy» sale de la misma consulta de resultados: ninguna consulta nueva. Base simulada; datos ficticios. */
const m = vi.hoisted(() => ({ sql: vi.fn(), resultados: { actual: [] as Record<string, unknown>[] } }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/portal-institucion-server', () => ({ portalDeLaMateria: vi.fn() }))

import { leerMateriaPersonal } from './autodidacta-server'

const unidades = [{ id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'A' }, { id: 't2', name: 'B' }] }]
// 20/12/2026 12:00 AR.
const AHORA = new Date('2026-12-20T15:00:00Z')

beforeEach(() => {
  vi.clearAllMocks()
  m.sql.mockImplementation(async (partes: TemplateStringsArray) => {
    const q = partes.join('?')
    if (q.includes('FROM teacher_programs')) return [{ id: 7, subject_name: 'M', fecha_examen: '2027-01-09', units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, programa_compartido_id: null }]
    if (q.includes('autodidacta_usos')) return []
    if (q.includes('autodidacta_resultados')) return m.resultados.actual
    return []
  })
})

describe('CI2 · leerMateriaPersonal', () => {
  it('una práctica de hoy y un diagnóstico de ayer: practicoHoy, y mañana es B; tres consultas, como antes', async () => {
    m.resultados.actual = [
      { tipo: 'diagnostico', por_tema: [], creado_el: '2026-12-19T15:00:00Z' },
      { tipo: 'practica', por_tema: [{ tema: 'A', correctas: 1, total: 3 }], creado_el: '2026-12-20T13:00:00Z' },
    ]
    const materia = await leerMateriaPersonal('u', 7, AHORA)
    expect(materia?.practicoHoy).toBe(true)
    expect(materia?.manana?.tipo).toBe('temas')
    expect(m.sql).toHaveBeenCalledTimes(3)
  })
  it('sin práctica de hoy (solo el diagnóstico de hoy): no', async () => {
    m.resultados.actual = [{ tipo: 'diagnostico', por_tema: [], creado_el: '2026-12-20T13:00:00Z' }]
    expect((await leerMateriaPersonal('u', 7, AHORA))?.practicoHoy).toBe(false)
  })
})
