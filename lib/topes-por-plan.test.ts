import { describe, expect, it } from 'vitest'
import {
  CONSULTA_DE_CONSUMO, TOPES_PROVISORIOS, USO_TOTAL, agruparConMinimo, consumoMaximo, diaDeHace, ejesPasados, esSoloLectura,
  grupoDePlan, informeAgregado, lunesDe, pasariaElTope, percentil, resumenDePasos, topesEnObservacion, type FilaDeConsumo,
} from './topes-por-plan'

const f = (docente: string, dia: string, usd: number, uso = 'quiz_generation', plan: unknown = '0', llamadas = 1): FilaDeConsumo => ({ docente, plan, uso, dia, usd, llamadas })

describe('válvula', () => {
  it('sólo observar o 1 la prenden', () => {
    expect(topesEnObservacion({})).toBe(false)
    expect(topesEnObservacion({ MAESTRIA_TOPES_POR_PLAN: '' })).toBe(false)
    expect(topesEnObservacion({ MAESTRIA_TOPES_POR_PLAN: 'si' })).toBe(false)
    expect(topesEnObservacion({ MAESTRIA_TOPES_POR_PLAN: 'observar' })).toBe(true)
    expect(topesEnObservacion({ MAESTRIA_TOPES_POR_PLAN: '1' })).toBe(true)
  })
})

describe('plan y fechas', () => {
  it('grupoDePlan', () => {
    expect(grupoDePlan('0')).toBe('gratis')
    expect(grupoDePlan(null)).toBe('gratis')
    expect(grupoDePlan(3)).toBe('pago')
  })
  it('lunesDe y diaDeHace', () => {
    expect(lunesDe('2026-12-09')).toBe('2026-12-07')
    expect(lunesDe('2026-12-06')).toBe('2026-11-30')
    expect(diaDeHace(7, new Date('2026-12-09T12:00:00Z'))).toBe('2026-12-02')
  })
})

describe('pasaría el tope', () => {
  it('consumoMaximo toma el mejor día y la mejor semana', () => {
    const c = consumoMaximo([f('a', '2026-12-07', 0.2), f('a', '2026-12-07', 0.1, 'otro'), f('a', '2026-12-09', 0.4)])
    expect(c.usdDia).toBeCloseTo(0.4)
    expect(c.usdSemana).toBeCloseTo(0.7)
    expect(c.llamadasDia).toBe(2)
  })
  it('es estrictamente mayor', () => {
    expect(pasariaElTope({ usdPorDia: 1 }, { usdDia: 1, usdSemana: 0, llamadasDia: 0 })).toBe(false)
    expect(ejesPasados({ usdPorDia: 1, llamadasPorDia: 5 }, { usdDia: 2, usdSemana: 0, llamadasDia: 6 })).toEqual(['usdPorDia', 'llamadasPorDia'])
    expect(pasariaElTope({}, { usdDia: 99, usdSemana: 99, llamadasDia: 99 })).toBe(false)
  })
  it('resumenDePasos cuenta por grupo y uso, y respeta la ventana', () => {
    const filas = [
      f('a', '2026-12-08', 0.5, 'quiz_generation', '0'),
      f('b', '2026-12-08', 0.01, 'quiz_generation', '0'),
      f('c', '2026-12-08', 3, 'quiz_generation', '2'),
      f('a', '2026-11-01', 9, 'quiz_generation', '0'),
    ]
    const r = resumenDePasos(filas, TOPES_PROVISORIOS, '2026-12-02')
    const gratis = r.find((x) => x.grupo === 'gratis' && x.uso === USO_TOTAL)!
    expect(gratis).toMatchObject({ docentesActivos: 2, pasarian: 1 })
    expect(r.find((x) => x.grupo === 'pago' && x.uso === USO_TOTAL)).toMatchObject({ docentesActivos: 1, pasarian: 1 })
    const todo = resumenDePasos(filas, TOPES_PROVISORIOS, '2026-01-01')
    expect(todo.find((x) => x.grupo === 'gratis' && x.uso === USO_TOTAL)!.pasarian).toBe(1)
  })
})

describe('agregados anónimos', () => {
  it('percentil', () => {
    expect(percentil([], 0.5)).toBe(0)
    expect(percentil([1, 2, 3, 4, 5], 0.5)).toBe(3)
    expect(percentil([0, 10], 0.9)).toBeCloseTo(9)
  })
  const muchos = (uso: string, n: number, plan = '0') => Array.from({ length: n }, (_, i) => f(`${uso}-${i}`, '2026-12-08', 0.1 * (i + 1), uso, plan))
  it('junta en otros lo chico y suprime si sigue chico', () => {
    const { grupos, suprimidos } = agruparConMinimo([...muchos('A', 6), ...muchos('B', 3), ...muchos('C', 3)], (x) => x.uso)
    expect(Object.keys(grupos).sort()).toEqual(['A', 'otros'])
    expect(grupos.otros.docentes).toBe(6)
    expect(suprimidos).toBe(0)
    const r = agruparConMinimo([...muchos('A', 6), ...muchos('B', 2)], (x) => x.uso)
    expect(Object.keys(r.grupos)).toEqual(['A'])
    expect(r.suprimidos).toBe(1)
  })
  it('el informe no lleva ids ni emails', () => {
    const inf = informeAgregado([...muchos('quiz', 6), ...muchos('x', 6, '3')], 28)
    expect(inf.docentesActivos).toBe(12)
    expect(Object.keys(inf.porPlan.grupos).sort()).toEqual(['gratis', 'pago'])
    expect(JSON.stringify(inf)).not.toMatch(/quiz-\d|x-\d/)
  })
  it('con pocos docentes no hay total', () => {
    expect(informeAgregado(muchos('A', 2), 28)).toMatchObject({ docentesActivos: null, total: null })
  })
})

describe('esSoloLectura', () => {
  it('acepta la consulta de consumo', () => expect(esSoloLectura(CONSULTA_DE_CONSUMO)).toBe(true))
  it('rechaza todo lo demás', () => {
    for (const q of ['DELETE FROM users', 'SELECT 1; DROP TABLE users', 'update users set x=1', 'WITH x AS (DELETE FROM a RETURNING *) SELECT * FROM x', 'SELECT 1; SELECT 2', 'INSERT INTO a VALUES (1)', 'SET ROLE x'])
      expect(esSoloLectura(q), q).toBe(false)
  })
})

describe('BG1 · supresión complementaria', () => {
  it('sin sumas: ningún grupo trae llamadas ni USD totales', () => {
    const filas = Array.from({ length: 6 }, (_, i) => ({ docente: `d${i}`, plan: '0', uso: 'generar_cuestionario', dia: '2026-12-01', usd: 0.1, llamadas: 2 }))
    const inf = informeAgregado(filas, 28)
    expect(JSON.stringify(inf)).not.toMatch(/llamadas|usdTotal/)
  })
  it('si un plan se suprime, la cantidad total tampoco se muestra (no se despeja por resta)', () => {
    const gratis = Array.from({ length: 6 }, (_, i) => ({ docente: `g${i}`, plan: '0', uso: 'u', dia: '2026-12-01', usd: 0.1, llamadas: 1 }))
    const pago = Array.from({ length: 2 }, (_, i) => ({ docente: `p${i}`, plan: '2', uso: 'u', dia: '2026-12-01', usd: 0.5, llamadas: 1 }))
    const inf = informeAgregado([...gratis, ...pago], 28)
    expect(inf.porPlan.suprimidos).toBe(1)
    expect(inf.docentesActivos).toBeNull()
    expect(inf.total?.docentes).toBeNull()
  })
})
