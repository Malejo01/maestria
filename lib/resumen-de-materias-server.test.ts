import { beforeEach, describe, expect, it, vi } from 'vitest'

const sql = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql }))

import { leerResumenDeMaterias, MAX_MATERIAS_EN_EL_RESUMEN, resumirMateria } from './resumen-de-materias-server'

const unidades = [
  { id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }, { id: 't3', name: 'Integrales' }] },
]

beforeEach(() => sql.mockReset())

describe('BX5 · resumirMateria', () => {
  it('cuenta Bien, a reforzar y sin datos, y trae los más flojos', () => {
    const r = resumirMateria({ id: 1, nombre: 'Análisis', fechaExamen: null, unidades }, [
      { por_tema: [{ tema: 'Límites', correctas: 3, total: 3 }, { tema: 'Derivadas', correctas: 0, total: 3 }] },
    ])
    expect(r).toMatchObject({ temasTotal: 3, bien: 1, reforzar: 1, sinDatos: 1, flojos: ['Derivadas'], hayResultados: true })
  })
  it('sin resultados: todo sin datos', () => {
    const r = resumirMateria({ id: 1, nombre: 'A', fechaExamen: null, unidades }, [])
    expect(r).toMatchObject({ bien: 0, reforzar: 0, sinDatos: 3, hayResultados: false })
  })
})

describe('BX5 · leerResumenDeMaterias en lote', () => {
  it('lee todas las materias con dos consultas, sin una por materia', async () => {
    sql.mockResolvedValueOnce([
      { id: 1, subject_name: 'A', fecha_examen: null, units: unidades },
      { id: 2, subject_name: 'B', fecha_examen: null, units: unidades },
      { id: 3, subject_name: 'C', fecha_examen: null, units: unidades },
    ])
    sql.mockResolvedValueOnce([
      { program_id: 1, por_tema: [{ tema: 'Límites', correctas: 2, total: 2 }] },
      { program_id: 3, por_tema: [{ tema: 'Derivadas', correctas: 0, total: 2 }] },
    ])
    const r = await leerResumenDeMaterias('u')
    expect(sql).toHaveBeenCalledTimes(2)
    expect(r.hayMas).toBe(false)
    expect(r.materias.map((m) => [m.id, m.bien, m.reforzar])).toEqual([[1, 1, 0], [2, 0, 0], [3, 0, 1]])
  })
  it('sin materias, una sola consulta y vacío', async () => {
    sql.mockResolvedValueOnce([])
    expect(await leerResumenDeMaterias('u')).toEqual({ materias: [], hayMas: false })
    expect(sql).toHaveBeenCalledTimes(1)
  })
  it('limita a las más cercanas y avisa que hay más', async () => {
    sql.mockResolvedValueOnce(Array.from({ length: MAX_MATERIAS_EN_EL_RESUMEN + 1 }, (_, i) => ({ id: i + 1, subject_name: `M${i}`, fecha_examen: null, units: [] })))
    sql.mockResolvedValueOnce([])
    const r = await leerResumenDeMaterias('u')
    expect(r.materias).toHaveLength(MAX_MATERIAS_EN_EL_RESUMEN)
    expect(r.hayMas).toBe(true)
  })
  it('sin la migración (42P01), vacío', async () => {
    sql.mockRejectedValueOnce(Object.assign(new Error('no existe'), { code: '42P01' }))
    expect(await leerResumenDeMaterias('u')).toEqual({ materias: [], hayMas: false })
  })
})
