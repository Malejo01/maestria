import { describe, expect, it } from 'vitest'
import { CONSIGNAS, RESPUESTAS, armarTrabajos, coincidencia, desviosGraves, matrizDeConfusion } from './medir-trabajo-practico'
import { MAXIMO_CONSIGNAS, MINIMO_CONSIGNAS, MINIMO_RESPUESTA, consignasValidas } from '../../lib/trabajo-practico'
import { LARGO_MAXIMO_RESPUESTA } from '../../lib/ensayo'

describe('medir-trabajo-practico · el set', () => {
  it('tiene de 2 a 4 consignas válidas y 20 respuestas con los tres niveles', () => {
    expect(CONSIGNAS.length).toBeGreaterThanOrEqual(MINIMO_CONSIGNAS)
    expect(CONSIGNAS.length).toBeLessThanOrEqual(MAXIMO_CONSIGNAS)
    expect(consignasValidas(CONSIGNAS, CONSIGNAS.map((c) => c.tema))).toHaveLength(CONSIGNAS.length)
    expect(RESPUESTAS).toHaveLength(20)
    expect(new Set(RESPUESTAS.map((r) => r.esperado))).toEqual(new Set(['logrado', 'en_proceso', 'inicial']))
    for (const r of RESPUESTAS) {
      expect(r.texto.length).toBeGreaterThanOrEqual(MINIMO_RESPUESTA)
      expect(r.texto.length).toBeLessThanOrEqual(LARGO_MAXIMO_RESPUESTA)
    }
  })
  it('arma 5 trabajos de una respuesta por consigna, sin repetir ninguna respuesta', () => {
    const t = armarTrabajos()
    expect(t).toHaveLength(5)
    for (const trabajo of t) expect(trabajo.map((r) => r.consignaId)).toEqual(CONSIGNAS.map((c) => c.id))
    expect(new Set(t.flat()).size).toBe(20)
  })
})

describe('medir-trabajo-practico · las cuentas', () => {
  const pares = [
    { a: 'logrado', b: 'logrado' },
    { a: 'logrado', b: 'en_proceso' },
    { a: 'inicial', b: 'logrado' },
    { a: 'en_proceso', b: 'en_proceso' },
  ] as const
  it('coincidencia, matriz y desvíos graves', () => {
    expect(coincidencia(pares)).toBe(50)
    expect(coincidencia([])).toBe(0)
    expect(matrizDeConfusion(pares).logrado).toEqual({ logrado: 1, en_proceso: 1, inicial: 0 })
    expect(desviosGraves(pares)).toBe(1)
  })
})
