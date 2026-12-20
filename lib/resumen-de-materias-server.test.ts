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

describe('CD3 · lo que necesita la tarjeta de la lista', () => {
  const ahora = new Date('2026-12-20T15:00:00Z')
  const resultados = [
    { por_tema: [{ tema: 'Límites', correctas: 1, total: 4 }], creado_el: '2026-12-10T12:00:00Z' },
    { por_tema: [{ tema: 'Derivadas', correctas: 3, total: 3 }], creado_el: new Date('2026-12-17T12:00:00Z') },
  ]
  it('trae temas practicados, última práctica y el día de hoy del plan (el mismo que «Para hoy»)', () => {
    const r = resumirMateria({ id: 1, nombre: 'A', fechaExamen: '2027-02-01', unidades }, resultados, ahora)
    expect(r.practicados).toBe(2)
    expect(r.ultimaPractica).toBe('2026-12-17T12:00:00.000Z')
    expect(r.hoy).toEqual({ temas: ['Límites'], simulacro: false })
  })
  it('una fecha de resultado inválida no rompe: sin última práctica', () => {
    const r = resumirMateria({ id: 1, nombre: 'A', fechaExamen: null, unidades }, [{ por_tema: [], creado_el: 'basura' }], ahora)
    expect(r.ultimaPractica).toBeNull()
  })
  it('sin fecha de examen no hay día de hoy; sin resultados no hay última práctica', () => {
    const r = resumirMateria({ id: 1, nombre: 'A', fechaExamen: null, unidades }, [], ahora)
    expect(r).toMatchObject({ hoy: null, ultimaPractica: null, practicados: 0 })
  })
})

describe('CJ7b · sinPase', () => {
  const ahora = new Date('2026-12-20T15:00:00Z')
  it('sin pase_hasta o vencido: sinPase; con el pase vigente: no', () => {
    expect(resumirMateria({ id: 1, nombre: 'A', fechaExamen: null, unidades }, [], ahora).sinPase).toBe(true)
    expect(resumirMateria({ id: 1, nombre: 'A', fechaExamen: null, unidades, paseHasta: '2026-12-19' }, [], ahora).sinPase).toBe(true)
    expect(resumirMateria({ id: 1, nombre: 'A', fechaExamen: null, unidades, paseHasta: '2027-01-30' }, [], ahora).sinPase).toBe(false)
  })
})

describe('BX5 · los números coinciden con la pantalla de la materia', () => {
  it('resumirMateria y leerMateriaPersonal cuentan igual sobre los mismos datos', async () => {
    const resultados = [
      { tipo: 'diagnostico', por_tema: [{ tema: 'Límites', correctas: 3, total: 3 }, { tema: 'Derivadas', correctas: 1, total: 4 }] },
      { tipo: 'practica', por_tema: [{ tema: 'Derivadas', correctas: 1, total: 2 }, { tema: 'Integrales', correctas: 1, total: 1 }] },
    ]
    const { leerMateriaPersonal } = await import('./autodidacta-server')
    sql.mockResolvedValueOnce([{ id: 9, subject_name: 'A', fecha_examen: null, units: unidades, pedagogy_profile: {}, nivel: 'Superior', pase_hasta: null, programa_compartido_id: null }])
    sql.mockResolvedValue(resultados)
    const materia = await leerMateriaPersonal('u', 9)
    expect(materia).not.toBeNull()
    const pantalla = materia!.estados
    const { nivelDelTema } = await import('./autodidacta-progreso')
    const nivel = (n: string) => pantalla.filter((e) => nivelDelTema(e) === n).length
    const resumen = resumirMateria({ id: 9, nombre: 'A', fechaExamen: null, unidades }, resultados)
    expect(resumen.bien).toBe(nivel('bien'))
    expect(resumen.sinDatos).toBe(nivel('sin_datos'))
    expect(resumen.reforzar).toBe(nivel('regular') + nivel('flojo'))
    expect(resumen.estados).toEqual(pantalla)
  })
})

describe('BX5 · leerResumenDeMaterias en lote', () => {
  it('sin detalle, no manda unidades ni estados', async () => {
    sql.mockResolvedValueOnce([{ id: 1, subject_name: 'A', fecha_examen: null, units: unidades }])
    sql.mockResolvedValueOnce([])
    const r = await leerResumenDeMaterias('u', { detalle: false })
    expect(r.materias[0]).toMatchObject({ temasTotal: 3, unidades: [], estados: [] })
  })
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

describe('CI2 · practicoHoy y mañana en el resumen', () => {
  const ahora = new Date('2026-12-20T15:00:00Z')
  it('una práctica de hoy: practicoHoy y mañana; el diagnóstico de hoy no cuenta', () => {
    const r = resumirMateria({ id: 1, nombre: 'A', fechaExamen: '2027-02-01', unidades }, [{ tipo: 'practica', por_tema: [], creado_el: '2026-12-20T13:00:00Z' }], ahora)
    expect(r.practicoHoy).toBe(true)
    expect(r.manana?.tipo).toBe('temas')
    const d = resumirMateria({ id: 1, nombre: 'A', fechaExamen: '2027-02-01', unidades }, [{ tipo: 'diagnostico', por_tema: [], creado_el: '2026-12-20T13:00:00Z' }], ahora)
    expect(d.practicoHoy).toBe(false)
  })
  it('leerResumenDeMaterias trae el tipo en la misma consulta de resultados (siguen siendo dos)', async () => {
    sql.mockReset()
    sql.mockResolvedValueOnce([{ id: 1, subject_name: 'A', fecha_examen: '2027-02-01', units: unidades }])
    sql.mockResolvedValueOnce([{ program_id: 1, tipo: 'simulacro', por_tema: [], creado_el: '2026-12-20T13:00:00Z' }])
    const r = await leerResumenDeMaterias('u', { detalle: false }, ahora)
    expect(sql).toHaveBeenCalledTimes(2)
    expect(r.materias[0].practicoHoy).toBe(true)
    expect(String(sql.mock.calls[1][0].join('?'))).toContain('tipo')
  })
})
