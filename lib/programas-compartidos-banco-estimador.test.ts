import { describe, expect, it } from 'vitest'
import { calibracionDeLotes, estimarCostoDelBanco, TASA_DE_DESCARTE_POR_DEFECTO, type CostosDelBanco, type LoteMedido } from './programas-compartidos-banco'

// L12.1 · Filas sintéticas que reproducen los agregados observados: unidades de USD 0,42–0,52, 28 % de descarte y unos USD 0,0053 por pregunta que entra.
const LOTES: LoteMedido[] = [
  { programaId: 1, gastadoUsd: 0.42, preguntasNuevas: 80 },
  { programaId: 1, gastadoUsd: 0.5, preguntasNuevas: 92 },
  { programaId: 1, gastadoUsd: 0.52, preguntasNuevas: 98 },
  { programaId: 2, gastadoUsd: 0.46, preguntasNuevas: 87 },
  { programaId: 2, gastadoUsd: 0.48, preguntasNuevas: 93 },
]
// Lo que se medía del uso de las alumnas y daba el «caso típico» de USD 0,08.
const COSTOS: CostosDelBanco = { generacion: { mediana: 0.0025, p90: 0.005 }, verificador: { mediana: 0.0004, p90: 0.0008 }, verificacionesPorGeneracion: 8 }
/** Una unidad típica: 6 temas vacíos = 90 preguntas. */
const UNIDAD = { temas: 6, porTema: 15 }
const gastado = LOTES.reduce((s, l) => s + l.gastadoUsd, 0)
const nuevas = LOTES.reduce((s, l) => s + l.preguntasNuevas, 0)
const realDeLaUnidad = (gastado / nuevas) * 90

describe('L12.1 · calibración con los lotes guardados', () => {
  it('las filas sintéticas reproducen los agregados', () => {
    expect(gastado / nuevas).toBeCloseTo(0.0053, 4)
    expect(realDeLaUnidad).toBeGreaterThan(0.42)
    expect(realDeLaUnidad).toBeLessThan(0.52)
  })

  it('el estimado de una unidad cae dentro de ±25 % de lo gastado y el caso típico no queda por debajo', () => {
    const calibracion = calibracionDeLotes(LOTES, 1)
    const e = estimarCostoDelBanco({ ...UNIDAD, costos: { ...COSTOS, calibracion } })
    for (const l of LOTES) {
      expect(e.medianaUsd).toBeGreaterThan(l.gastadoUsd * 0.75)
      expect(e.medianaUsd).toBeLessThan(l.gastadoUsd * 1.25)
    }
    expect(e.medianaUsd).toBeGreaterThanOrEqual((0.52 + 0.5 + 0.42) / 270 * 90 - 1e-9)
    expect(e.p90Usd).toBeGreaterThan(e.medianaUsd)
    expect(e.sinMedir).toBe(false)
  })

  it('usa los lotes del programa; si no tiene, los de todos; sin ninguno, null', () => {
    const otro: LoteMedido = { programaId: 9, gastadoUsd: 1, preguntasNuevas: 100 }
    expect(calibracionDeLotes([...LOTES, otro], 9)?.porPregunta.mediana).toBeCloseTo(0.01, 6)
    expect(calibracionDeLotes(LOTES, 9)?.porPregunta.mediana).toBeCloseTo(gastado / nuevas, 6)
    expect(calibracionDeLotes([], 9)).toBeNull()
  })

  it('un lote sin gasto o con muy pocas preguntas no calibra', () => {
    expect(calibracionDeLotes([{ programaId: 1, gastadoUsd: 0, preguntasNuevas: 50 }, { programaId: 1, gastadoUsd: 0.4, preguntasNuevas: 2 }], 1)).toBeNull()
  })

  it('calibrado, cuesta por las preguntas que faltan', () => {
    const costos = { ...COSTOS, calibracion: calibracionDeLotes(LOTES, 1) }
    expect(estimarCostoDelBanco({ ...UNIDAD, preguntas: 45, costos }).medianaUsd).toBeCloseTo(((0.42 + 0.5 + 0.52) / 270) * 45, 6)
    expect(estimarCostoDelBanco({ ...UNIDAD, preguntas: 0, costos })).toMatchObject({ generaciones: 0, medianaUsd: 0, p90Usd: 0 })
  })
})

describe('L12.1 · sin lotes, el modelo corregido', () => {
  it('cuenta los descartes, las dos llamadas del verificador por pregunta y los reintentos', () => {
    expect(TASA_DE_DESCARTE_POR_DEFECTO).toBe(0.28)
    const e = estimarCostoDelBanco({ ...UNIDAD, costos: COSTOS })
    // 90 / 0,72 = 125 generadas -> 13 tandas de 10 -> x1,5 de reintentos = 20 generaciones, con 20 verificaciones cada una
    expect(e.generaciones).toBe(20)
    expect(e.porGeneracion.mediana).toBeCloseTo(0.0025 + 20 * 0.0004, 8)
  })
  it('si se midieron más de dos verificaciones por pregunta, usa las medidas', () => {
    const e = estimarCostoDelBanco({ ...UNIDAD, costos: { ...COSTOS, verificacionesPorGeneracion: 25 } })
    expect(e.porGeneracion.mediana).toBeCloseTo(0.0025 + 25 * 0.0004, 8)
  })
})
