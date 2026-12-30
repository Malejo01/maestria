/** L59 · K12: cuántos alumnos quedan fuera del cupo al cerrar un curso. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sql: vi.fn(), cursos: vi.fn(), sinPlan: vi.fn(), lugares: vi.fn(), crudos: vi.fn(), resumen: vi.fn() }))
vi.mock('@/lib/db', () => ({ sql: m.sql }))
vi.mock('@/lib/cursos-institucion-server', () => ({ cursosDeLaDocente: m.cursos }))
vi.mock('@/lib/plan-del-curso-server', () => ({ cursosSinPlan: m.sinPlan }))
vi.mock('@/lib/alumnos-docente-server', () => ({ lugaresDelDocente: m.lugares, lugaresCrudos: m.crudos }))
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => true }))
vi.mock('@/lib/planes-server', () => ({ resumenDelPlan: m.resumen }))

import { alCerrarElCurso } from './cierre-de-curso-en-el-plan-server'

/** Antes de cerrar no cuenta nadie; después, lo que diga `porTipo`. */
function despues(porTipo: { particulares: number; cursos: number[] }) {
  const total = porTipo.particulares + porTipo.cursos.reduce((a, n) => a + n, 0)
  m.lugares.mockImplementation(async (_id: string, sin: readonly number[]) => (sin.includes(20) ? { total: 0, porTipo: { particulares: 0, cursos: [] } } : { total, porTipo }))
  // Para el plan pago se lee persona por persona: los particulares en el grupo 7 y cada curso en el suyo (20, 21…).
  const enGrupo = (grupoId: number, n: number) => Array.from({ length: n }, (_, i) => ({ userId: `${grupoId}-${i}`, nombre: `A ${grupoId}-${i}`, grupoId, seSumoEl: '2026-12-01T00:00:00Z', ejemplo: false }))
  m.crudos.mockResolvedValue([[...enGrupo(7, porTipo.particulares), ...porTipo.cursos.flatMap((n, i) => enGrupo(20 + i, n))], [], []])
}

beforeEach(() => {
  vi.clearAllMocks()
  m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }])
  m.sinPlan.mockResolvedValue({ materias: [2], grupos: [20] })
  m.sql.mockResolvedValue([{ grupo_id: 20, materia: 'M' }])
  m.resumen.mockResolvedValue({ estado: 'activo', cupo: 5, cupoGratis: 2, alumnosPorCurso: 35 })
})

const fuera = async () => (await alCerrarElCurso('doc', null, 1))!.fuera

describe('K12 · cuántos quedan fuera', () => {
  it('en un plan pago: lo que se pasa del cupo', async () => {
    despues({ particulares: 9, cursos: [] })
    expect(await fuera()).toBe(4)
  })

  it('en el gratis: los particulares que sobran, lo que pasa de 35 en el curso más grande y los otros cursos enteros', async () => {
    m.resumen.mockResolvedValue({ estado: 'gratis', cupo: 2, cupoGratis: 2, alumnosPorCurso: 35 })
    despues({ particulares: 3, cursos: [4, 40] })
    expect(await fuera()).toBe(1 + 5 + 4)
  })

  it('si entra en el plan, nadie', async () => {
    despues({ particulares: 4, cursos: [] })
    expect(await fuera()).toBe(0)
  })
})

describe('K12 · si le quedan otros cursos del instituto abiertos', () => {
  const conOtros = async () => (await alCerrarElCurso('doc', null, 1))!.conOtrosCursos
  const enElGratis = () => m.resumen.mockResolvedValue({ estado: 'gratis', cupo: 2, cupoGratis: 2, alumnosPorCurso: 35 })

  it('en el gratis lo dice', async () => {
    enElGratis()
    m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }, { id: 2, programaId: 6 }])
    despues({ particulares: 4, cursos: [] })
    expect(await conOtros()).toBe(true)
  })

  it('sin otros cursos, o en un plan pago, no', async () => {
    enElGratis()
    despues({ particulares: 4, cursos: [] })
    expect(await conOtros()).toBeUndefined()
    m.resumen.mockResolvedValue({ estado: 'activo', cupo: 2, cupoGratis: 2, alumnosPorCurso: 35 })
    m.cursos.mockResolvedValue([{ id: 1, programaId: 5 }, { id: 2, programaId: 6 }])
    expect(await conOtros()).toBeUndefined()
  })
})

describe('K12 · el plan Aula y la docente particular', () => {
  it('Aula: el total entra pero un curso pasa de 35: los que frena el envío', async () => {
    m.resumen.mockResolvedValue({ estado: 'activo', tipo: 'aula', cupo: 70, cupoGratis: 2, alumnosPorCurso: 35 })
    despues({ particulares: 0, cursos: [38] })
    expect(await alCerrarElCurso('doc', null, 1)).toMatchObject({ fuera: 3, corto: { tipo: 'porCurso', porCurso: 35 } })
    expect(m.crudos).toHaveBeenCalledWith('doc', [])
  })

  it('en la prueba no se frena a nadie, así que no hay «quedan fuera»', async () => {
    m.resumen.mockResolvedValue({ estado: 'prueba', cupo: 5, cupoGratis: 2, alumnosPorCurso: 35 })
    despues({ particulares: 9, cursos: [] })
    expect(await alCerrarElCurso('doc', null, 1)).toMatchObject({ fuera: 0, corto: { tipo: 'cupo', cupo: 5 } })
  })

  it('particular en el gratis (K10): sin curso gratis, todos cuentan contra el cupo', async () => {
    m.resumen.mockResolvedValue({ estado: 'gratis', modalidad: 'particular', cupo: 2, cupoGratis: 2, alumnosPorCurso: 35 })
    despues({ particulares: 1, cursos: [8] })
    expect(await alCerrarElCurso('doc', null, 1)).toMatchObject({ fuera: 7, corto: { tipo: 'gratis', particulares: 2, porCurso: null } })
  })
})
