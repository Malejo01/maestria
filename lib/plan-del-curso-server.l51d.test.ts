import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** L51 (C618) · Docente que es solo del instituto: tiene un curso abierto y ninguna materia fuera de esos cursos. */
const m = vi.hoisted(() => ({ sql: vi.fn(), cursos: vi.fn(), disponibles: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDeLaDocente: m.cursos, cursosDisponibles: m.disponibles }))

import { soloDaCursosDelInstituto } from './plan-del-curso-server'

/** La primera lectura es la de las materias de los cursos (cursosSinPlan); la segunda, las propias fuera de ellas. */
const conMaterias = (delCurso: number[], propias: number[]) => {
  m.sql.mockImplementation(async (partes: TemplateStringsArray) =>
    partes.join('?').includes('materia_id') ? delCurso.map((id) => ({ materia_id: id, grupo_id: null })) : propias.map(() => ({ '?column?': 1 })),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('MAESTRIA_INSTITUCIONES', '1')
  vi.stubEnv('MAESTRIA_INSTITUCIONES_CURSOS', '1')
  m.disponibles.mockResolvedValue(true)
  m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }])
})
afterEach(() => vi.unstubAllEnvs())

describe('soloDaCursosDelInstituto', () => {
  it('solo la materia del curso: sí', async () => {
    conMaterias([2], [])
    expect(await soloDaCursosDelInstituto('doc')).toBe(true)
  })
  it('sin ninguna materia: sí', async () => {
    conMaterias([], [])
    expect(await soloDaCursosDelInstituto('doc')).toBe(true)
  })
  it('con una materia propia: no', async () => {
    conMaterias([2], [9])
    expect(await soloDaCursosDelInstituto('doc')).toBe(false)
  })
  it('sin curso abierto: no', async () => {
    m.cursos.mockResolvedValue([])
    conMaterias([], [])
    expect(await soloDaCursosDelInstituto('doc')).toBe(false)
  })
  it('sin los cursos disponibles: no', async () => {
    m.disponibles.mockResolvedValue(false)
    expect(await soloDaCursosDelInstituto('doc')).toBe(false)
    expect(m.sql).not.toHaveBeenCalled()
  })
})
