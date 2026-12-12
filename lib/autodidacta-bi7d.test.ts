import { describe, expect, it } from 'vitest'
import { filasDelPlan, rotuloDeUnidad, TEMAS_DEL_DIAGNOSTICO } from './autodidacta'
import { temasAReforzar, temasSinEvaluar, progresoPorUnidad, type EstadoConConteo } from './autodidacta-progreso'

const dia = (n: number, simulacro = false) => ({ fecha: `d${n}`, temas: ['t'], simulacro })

describe('BI7d · filasDelPlan', () => {
  const resto = [...Array.from({ length: 50 }, (_, i) => dia(i + 1)), dia(51, true), dia(52, true)]
  it('muestra los próximos 7 días y las filas de simulacro del final', () => {
    const { visibles, ocultas } = filasDelPlan(resto)
    expect(visibles.map((d) => d.fecha)).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd51', 'd52'])
    expect(ocultas).toBe(43)
  })
  it('con el plan completo, todas y nada oculto', () => {
    const r = filasDelPlan(resto, { completo: true })
    expect(r.visibles).toHaveLength(52)
    expect(r.ocultas).toBe(0)
  })
  it('un plan corto no oculta nada y no duplica simulacros', () => {
    const corto = [dia(1), dia(2, true)]
    expect(filasDelPlan(corto)).toEqual({ visibles: corto, ocultas: 0 })
    expect(filasDelPlan([])).toEqual({ visibles: [], ocultas: 0 })
  })
})

describe('BI7d · rotuloDeUnidad', () => {
  it('antepone «Unidad N ·» si el nombre no lo trae', () => {
    expect(rotuloDeUnidad(2, 'Geometría')).toBe('Unidad 2 · Geometría')
  })
  it('no repite si ya empieza con «Unidad N»', () => {
    expect(rotuloDeUnidad(1, 'Unidad 1: El desarrollo cognitivo')).toBe('Unidad 1: El desarrollo cognitivo')
    expect(rotuloDeUnidad(3, 'unidad III - Álgebra')).toBe('unidad III - Álgebra')
    expect(rotuloDeUnidad(1, 'Unidad 1')).toBe('Unidad 1')
  })
  it('una palabra que sólo empieza parecido no cuenta', () => {
    expect(rotuloDeUnidad(1, 'Unidades de medida')).toBe('Unidad 1 · Unidades de medida')
  })
})

describe('BI7d · temasAReforzar y temasSinEvaluar', () => {
  const e = (tema: string, estado: EstadoConConteo['estado'], correctas: number, total: number): EstadoConConteo => ({ tema, estado, correctas, total })
  const estados = [e('A', 'reforzar', 0, 2), e('B', 'reforzar', 1, 2), e('C', 'sabido', 3, 3), e('D', 'sin_datos', 0, 0)]
  it('sólo los que las barras marcan Flojo, no los Regular', () => {
    expect(temasAReforzar(estados)).toEqual(['A'])
    expect(progresoPorUnidad([{ id: 'u', name: 'U', topics: [{ name: 'A' }, { name: 'B' }] }], estados)[0].temas.map((t) => t.nivel)).toEqual(['flojo', 'regular'])
  })
  it('cuenta los temas fuera del diagnóstico que siguen sin datos', () => {
    const temas = Array.from({ length: 24 }, (_, i) => `T${i}`)
    const est = temas.map((t, i) => e(t, i === 22 ? 'sabido' : 'sin_datos', i === 22 ? 3 : 0, i === 22 ? 3 : 0))
    expect(TEMAS_DEL_DIAGNOSTICO).toBe(20)
    expect(temasSinEvaluar(temas, est, TEMAS_DEL_DIAGNOSTICO)).toBe(3)
    expect(temasSinEvaluar(temas.slice(0, 20), est, TEMAS_DEL_DIAGNOSTICO)).toBe(0)
  })
})
