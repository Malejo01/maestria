import { describe, expect, it } from 'vitest'
import { armarInforme, cumpleMeta, resumir, type Corrida } from './medir-practica-alumno'

const c = (variante: Corrida['variante'], primeraS: number, totalS: number, costoUsd = 0.05): Corrida => ({ variante, pedido: 'mat-7', pedidas: 10, llegaron: 10, primeraS, totalS, costoUsd, sinVerificar: 0, malas: 0 })

describe('medir-practica-alumno', () => {
  it('resume p50 y p90 por variante y escala el costo a 10', () => {
    const r = resumir('despues', [c('despues', 5, 20), c('despues', 7, 30), c('despues', 11, 40), c('antes', 99, 99)])
    expect(r.corridas).toBe(3)
    expect(r.primera.p50).toBe(7)
    expect(r.primera.p90).toBe(11)
    expect(r.total.p90).toBe(40)
    expect(r.costoPorPractica10).toBeCloseTo(0.05)
    expect(cumpleMeta(r)).toBe(true)
    expect(cumpleMeta(resumir('despues', [c('despues', 13, 20)]))).toBe(false)
  })

  it('el informe compara antes y después', () => {
    const t = armarInforme([c('antes', 30, 30, 0.02), c('despues', 6, 25, 0.06)], { simulado: true, fecha: 'hoy', gastoUsd: 0.08, modelos: { generador: 'g', verificador: 'v' } })
    expect(t).toMatch(/EN SECO/)
    expect(t).toMatch(/se cumple/)
    expect(t).toMatch(/US\$0,0200 antes, US\$0,0600 después/)
  })
})
