import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L53: la lectura que protege un borrado no puede convertir una falla en «no es del instituto». */
const { sqlMock, disponibles, cursos } = vi.hoisted(() => ({ sqlMock: vi.fn(), disponibles: vi.fn(), cursos: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/cursos-institucion', () => ({ cursosActivos: () => true }))
vi.mock('@/lib/plan-del-curso', () => ({ cuentaParaElPlanDeLaDocente: () => false, acotarAlProgramaDelCurso: () => null }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDisponibles: disponibles, cursosDeLaDocente: cursos }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { cursosSinPlan, cursosSinPlanOFalla } from './plan-del-curso-server'

beforeEach(() => {
  vi.clearAllMocks()
  disponibles.mockResolvedValue(true)
  cursos.mockResolvedValue([{ id: 1, programaId: 7 }])
  sqlMock.mockResolvedValue([{ materia_id: 12, grupo_id: 3 }])
})

describe('cursosSinPlanOFalla', () => {
  it('lee lo mismo que cursosSinPlan', async () => {
    expect(await cursosSinPlanOFalla('doc')).toEqual({ materias: [12], grupos: [3] })
  })
  it.each([
    ['los cursos', () => cursos.mockRejectedValue(new Error('x'))],
    ['las materias', () => sqlMock.mockRejectedValue(new Error('x'))],
  ])('si falla la lectura de %s, lanza (y cursosSinPlan sigue dando nada)', async (_caso, romper) => {
    romper()
    await expect(cursosSinPlanOFalla('doc')).rejects.toThrow()
    expect(await cursosSinPlan('doc')).toEqual({ materias: [], grupos: [] })
  })
  it('las válvulas se tragan el error: con la tabla presente y «no disponible», lanza', async () => {
    disponibles.mockResolvedValue(false)
    sqlMock.mockResolvedValue([{ tabla: 'cursos_institucion' }])
    await expect(cursosSinPlanOFalla('doc')).rejects.toThrow()
  })
  it('sin la migración de cursos no hay nada que proteger', async () => {
    disponibles.mockResolvedValue(false)
    sqlMock.mockResolvedValue([{ tabla: null }])
    expect(await cursosSinPlanOFalla('doc')).toEqual({ materias: [], grupos: [] })
  })
})
