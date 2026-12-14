import { describe, expect, it } from 'vitest'
import { repartirConteos, repartirMezclaEnPartes } from './mezcla-repartida'
import { distributeQuestionCounts, type QuestionTypeMix } from './question-mix'
import { repartirEnLlamadas } from './quiz-generation'

const suma = (o: Record<string, number | undefined>) => Object.values(o).reduce<number>((a, b) => a + (b ?? 0), 0)

const MEZCLAS: QuestionTypeMix[] = [
  { numeric: 50, short_answer: 25, multiple_choice: 20, true_false: 5 },
  { numeric: 41, short_answer: 27, multiple_choice: 19, true_false: 13 },
  { multiple_choice: 50, true_false: 50 },
  { numeric: 9, multiple_choice: 1 },
  { short_answer: 1, numeric: 1, multiple_choice: 1, true_false: 1, ordering: 1 },
]

describe('repartirMezclaEnPartes (LS409c)', () => {
  it('20 = 10 + 10 con la mezcla de la cátedra: el total por tipo es 10/5/4/1, no 8/6/4/2', () => {
    const partes = repartirMezclaEnPartes(MEZCLAS[0], 20, [10, 10])!
    const total: Record<string, number> = {}
    for (const p of partes) for (const [t, c] of Object.entries(p)) total[t] = (total[t] ?? 0) + (c ?? 0)
    expect(total).toEqual({ numeric: 10, short_answer: 5, multiple_choice: 4, true_false: 1 })
  })

  it('para cualquier mezcla, total y reparto: cada parte suma su tamaño y la suma por tipo es la del total', () => {
    for (const mezcla of MEZCLAS) {
      for (let total = 13; total <= 50; total++) {
        const tamanios = repartirEnLlamadas(total)
        const partes = repartirMezclaEnPartes(mezcla, total, tamanios)!
        const esperado = Object.fromEntries(distributeQuestionCounts(mezcla, total).map((c) => [c.type, c.count]))
        const obtenido: Record<string, number> = {}
        partes.forEach((p, i) => {
          expect(suma(p)).toBe(tamanios[i])
          for (const [t, c] of Object.entries(p)) {
            expect(c, `${t} en cero como obligatorio`).toBeGreaterThan(0)
            obtenido[t] = (obtenido[t] ?? 0) + (c ?? 0)
          }
        })
        expect(obtenido).toEqual(esperado)
      }
    }
  })

  it('27 con mezcla impar: 9 + 9 + 9, y cada parte lleva una porción pareja de cada tipo', () => {
    const partes = repartirMezclaEnPartes(MEZCLAS[1], 27, [9, 9, 9])!
    const cuotas = Object.fromEntries(distributeQuestionCounts(MEZCLAS[1], 27).map((c) => [c.type, c.count]))
    for (const [tipo, total] of Object.entries(cuotas)) {
      const porParte = partes.map((p) => (p as Record<string, number>)[tipo] ?? 0)
      expect(porParte.reduce((a, b) => a + b, 0)).toBe(total)
      expect(Math.max(...porParte) - Math.min(...porParte)).toBeLessThanOrEqual(1)
    }
  })

  it('sin mezcla, o con una sola parte: no reparte nada', () => {
    expect(repartirMezclaEnPartes(undefined, 20, [10, 10])).toBeUndefined()
    expect(repartirMezclaEnPartes(MEZCLAS[0], 10, [10])).toBeUndefined()
  })

  it('repartirConteos parte una parte en mitades sin perder ni sumar', () => {
    const [a, b] = repartirConteos({ numeric: 5, true_false: 2, short_answer: 2 }, [5, 4])
    expect(suma(a)).toBe(5)
    expect(suma(b)).toBe(4)
    expect((a.numeric ?? 0) + (b.numeric ?? 0)).toBe(5)
    expect((a.true_false ?? 0) + (b.true_false ?? 0)).toBe(2)
  })
})
