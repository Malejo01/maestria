import { beforeEach, describe, expect, it, vi } from 'vitest'

const sql = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({ sql }))
const accesoEspiado = vi.hoisted(() => vi.fn())
vi.mock('@/lib/autodidacta-server', async (importOriginal) => {
  const real = await importOriginal<typeof import('./autodidacta-server')>()
  accesoEspiado.mockImplementation(real.accesoParaGenerar)
  return { ...real, accesoParaGenerar: accesoEspiado }
})

import { leerResumenDeMaterias, MAX_MATERIAS_EN_EL_RESUMEN, resumirMateria } from './resumen-de-materias-server'

const unidades = [
  { id: 'u1', name: 'U1', topics: [{ id: 't1', name: 'Límites' }, { id: 't2', name: 'Derivadas' }, { id: 't3', name: 'Integrales' }] },
]

// Con llaves: si `beforeEach` devuelve el mock, vitest lo llama como limpieza.
beforeEach(() => {
  sql.mockReset()
})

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
  it('leerResumenDeMaterias trae el tipo en la misma consulta de resultados (una sola para todas)', async () => {
    sql.mockReset()
    sql.mockResolvedValueOnce([{ id: 1, subject_name: 'A', fecha_examen: '2027-02-01', units: unidades }])
    sql.mockResolvedValueOnce([{ program_id: 1, tipo: 'simulacro', por_tema: [], creado_el: '2026-12-20T13:00:00Z' }])
    const r = await leerResumenDeMaterias('u', { detalle: false }, ahora)
    const deResultados = sql.mock.calls.map((c) => String(c[0].join('?'))).filter((q) => q.includes('autodidacta_resultados'))
    expect(deResultados).toHaveLength(1)
    expect(deResultados[0]).toContain('tipo')
    expect(r.materias[0].practicoHoy).toBe(true)
  })
})

describe('L30-a · C457 · sinCupo, con la misma regla que la página de la materia', () => {
  const ahora = new Date('2026-12-20T15:00:00Z')
  const materia = { id: 1, subject_name: 'A', fecha_examen: '2027-02-01', units: unidades }
  const diagnostico = [{ program_id: 1, tipo: 'diagnostico', por_tema: [{ tema: 'Límites', correctas: 1, total: 4 }], creado_el: '2026-12-10T12:00:00Z' }]
  function base(resultados: unknown[], usos: Record<string, unknown>[], paseHasta: string | null = null) {
    sql.mockImplementation(async (partes: TemplateStringsArray) => {
      const q = partes.join('?')
      if (q.includes('autodidacta_usos')) return usos.map((u) => ({ program_id: 1, ...u }))
      if (q.includes('autodidacta_resultados')) return resultados
      if (q.includes('SELECT user_id')) return [{ user_id: 'u', pase_hasta: paseHasta, programa_compartido_id: null }]
      return [{ ...materia, pase_hasta: paseHasta }]
    })
  }
  const leer = async () => (await leerResumenDeMaterias('u', { detalle: false, cupo: true }, ahora)).materias[0]
  it('sin pedir el cupo (historial), ni una consulta de cupo', async () => {
    base(diagnostico, [{ tipo: 'practica', n: 2 }])
    accesoEspiado.mockClear()
    const r = (await leerResumenDeMaterias('u', {}, ahora)).materias[0]
    expect(r.sinCupo).toBeUndefined()
    expect(accesoEspiado).not.toHaveBeenCalled()
    expect(sql).toHaveBeenCalledTimes(2)
  })
  it('con varias materias, los usos se leen en una sola consulta y cada una ve los suyos', async () => {
    const de = (id: number) => ({ ...diagnostico[0], program_id: id })
    sql.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const q = partes.join('?')
      if (q.includes('autodidacta_usos')) return [{ program_id: 1, tipo: 'practica', n: 2 }, { program_id: 3, tipo: 'practica', n: 1 }].filter((u) => !q.includes('program_id = ?') || u.program_id === valores[1])
      if (q.includes('autodidacta_resultados')) return [de(1), de(2), de(3)]
      if (q.includes('SELECT user_id')) return [{ user_id: 'u', pase_hasta: null, programa_compartido_id: null }]
      return [1, 2, 3].map((id) => ({ ...materia, id }))
    })
    const r = await leerResumenDeMaterias('u', { detalle: false, cupo: true }, ahora)
    expect(r.materias.map((m) => m.sinCupo)).toEqual([true, undefined, undefined])
    expect(sql.mock.calls.filter((c) => String(c[0].join('?')).includes('autodidacta_usos'))).toHaveLength(1)
  })
  it('las dos prácticas gratis usadas: sinCupo', async () => {
    base(diagnostico, [{ tipo: 'practica', n: 2 }])
    expect((await leer()).sinCupo).toBe(true)
  })
  it('con una práctica gratis libre, o con el pase vigente: no', async () => {
    base(diagnostico, [{ tipo: 'practica', n: 1 }])
    expect((await leer()).sinCupo).toBeUndefined()
    base(diagnostico, [{ tipo: 'practica', n: 2 }], '2027-02-08')
    expect((await leer()).sinCupo).toBeUndefined()
  })
  it('con lo de hoy hecho también lo consulta: la tarjeta no puede prometer la de mañana', async () => {
    base([{ program_id: 1, tipo: 'practica', por_tema: [{ tema: 'Límites', correctas: 1, total: 4 }], creado_el: '2026-12-20T13:00:00Z' }], [{ tipo: 'practica', n: 2 }])
    expect((await leer()).sinCupo).toBe(true)
  })
  it('el cupo mensual del básico del instituto se distingue', async () => {
    base(diagnostico, [])
    accesoEspiado.mockResolvedValueOnce({ personal: true, ajena: false, acceso: { pase: null, quedan: { diagnostico: 0, practica: 0, simulacro: 0 }, basico: { renuevaEl: '2027-01-01', cupo: { diagnostico: 1, practica: 4 } } } })
    expect(await leer()).toMatchObject({ sinCupo: true, cupoDelMes: true })
    base(diagnostico, [{ tipo: 'practica', n: 2 }])
    expect((await leer()).cupoDelMes).toBeUndefined()
  })
  it('si no se iba a ofrecer «Practicar hoy» (sin resultados), no consulta el cupo', async () => {
    base([], [{ tipo: 'practica', n: 2 }])
    expect((await leer()).sinCupo).toBeUndefined()
    expect(sql).toHaveBeenCalledTimes(2)
  })
  it('si falla la lectura del cupo, la lista sale igual y queda como antes', async () => {
    base(diagnostico, [])
    const antes = sql.getMockImplementation()!
    sql.mockImplementation(async (partes: TemplateStringsArray, ...valores: unknown[]) => {
      if (partes.join('?').includes('SELECT user_id')) throw new Error('se cayó')
      return antes(partes, ...valores)
    })
    const r = await leer()
    expect(r.id).toBe(1)
    expect(r.sinCupo).toBeUndefined()
  })
})
