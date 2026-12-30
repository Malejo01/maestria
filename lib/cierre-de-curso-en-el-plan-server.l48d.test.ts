import { beforeEach, describe, expect, it, vi } from 'vitest'

/** L48-8 (J5) · Cuántos alumnos pasan a contar al cerrar un curso y si el plan alcanza. */
const m = vi.hoisted(() => ({ sql: vi.fn(), cursos: vi.fn(), sinPlan: vi.fn(), lugares: vi.fn(), crudos: vi.fn(), resumen: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: m.sinPlan }))
vi.mock('@/lib/alumnos-docente-server', () => ({ lugaresDelDocente: m.lugares, lugaresCrudos: m.crudos }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => true }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: m.resumen }))

import { alCerrarElCurso } from './cierre-de-curso-en-el-plan-server'

/** Alumnos por grupo: el 7 es personal, el 20 y el 30 son de los cursos del instituto. */
let porGrupo: Record<number, number>
const lugares = async (_id: string, sin: readonly number[]) => {
  const total = Object.entries(porGrupo).filter(([g]) => !sin.includes(Number(g))).reduce((a, [, n]) => a + n, 0)
  return { total, porTipo: { particulares: total, cursos: [] }, porGrupo: new Map() }
}

beforeEach(() => {
  vi.clearAllMocks()
  porGrupo = { 7: 3, 20: 4, 30: 6 }
  m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }, { id: 2, programaId: 6 }])
  m.sinPlan.mockResolvedValue({ materias: [2, 3], grupos: [20, 30] })
  m.sql.mockResolvedValue([{ grupo_id: 20 }])
  m.lugares.mockImplementation(lugares)
  m.crudos.mockImplementation(async (_id: string, sin: readonly number[]) => [
    Object.entries(porGrupo).filter(([g]) => !sin.includes(Number(g))).flatMap(([g, n]) => Array.from({ length: n }, (_, i) => ({ userId: `${g}-${i}`, nombre: `A ${g}-${i}`, grupoId: Number(g), seSumoEl: '2026-12-01T00:00:00Z', ejemplo: false }))),
    [],
    [],
  ])
  m.resumen.mockResolvedValue({ estado: 'activo', cupo: 10, cupoGratis: 2, alumnosPorCurso: 35 })
})

describe('alCerrarElCurso', () => {
  it('pasan a contar los alumnos de los grupos de ese curso y el plan alcanza', async () => {
    expect(await alCerrarElCurso('doc', 'd@x.invalid', 1)).toMatchObject({ pasan: 4, total: 7, corto: null })
  })
  it('si se pasa del cupo, dice para cuántos alcanza', async () => {
    m.resumen.mockResolvedValue({ estado: 'activo', cupo: 5, cupoGratis: 2, alumnosPorCurso: 35 })
    expect(await alCerrarElCurso('doc', null, 1)).toMatchObject({ pasan: 4, total: 7, corto: { tipo: 'cupo', cupo: 5 } })
  })
  it('justo en el cupo no está corto', async () => {
    m.resumen.mockResolvedValue({ estado: 'activo', cupo: 7, cupoGratis: 2, alumnosPorCurso: 35 })
    expect((await alCerrarElCurso('doc', null, 1))?.corto).toBeNull()
  })
  it('en el gratis vale la regla de particulares y un curso', async () => {
    m.resumen.mockResolvedValue({ estado: 'gratis', cupo: 2, cupoGratis: 2, alumnosPorCurso: 35 })
    expect((await alCerrarElCurso('doc', null, 1))?.corto).toEqual({ tipo: 'gratis', particulares: 2, porCurso: 35 })
    m.lugares.mockImplementation(async (id: string, sin: readonly number[]) => ({ ...(await lugares(id, sin)), porTipo: { particulares: 0, cursos: [30] } }))
    expect((await alCerrarElCurso('doc', null, 1))?.corto).toBeNull()
  })
  it('exento: nunca queda corto', async () => {
    m.resumen.mockResolvedValue({ estado: 'exento', cupo: null, cupoGratis: 2, alumnosPorCurso: 35 })
    expect((await alCerrarElCurso('doc', null, 1))?.corto).toBeNull()
  })
  it('con otro curso abierto sobre el mismo programa no se mueve nadie', async () => {
    m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }, { id: 2, programaId: 5 }])
    expect(await alCerrarElCurso('doc', null, 1)).toEqual({ pasan: 0, total: 0, materia: '', fuera: 0, corto: null })
    expect(m.lugares).not.toHaveBeenCalled()
  })
  it('pasado el piloto (nada queda afuera del plan) no se mueve nadie', async () => {
    m.sinPlan.mockResolvedValue({ materias: [], grupos: [] })
    expect((await alCerrarElCurso('doc', null, 1))?.pasan).toBe(0)
  })
  it('un curso que no es suyo o está cerrado: null', async () => {
    expect(await alCerrarElCurso('doc', null, 99)).toBeNull()
  })
})
