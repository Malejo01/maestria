import { describe, expect, it } from 'vitest'
import { temasQueCostaron } from './temas-que-costaron'

const de = (tema: string, n: number) => Array.from({ length: n }, () => ({ topicName: tema }))

describe('EQF7 · temasQueCostaron', () => {
  it('nombra el tema que salió mal aunque la nota sea buena', () => {
    expect(temasQueCostaron(de('Suma', 11), de('Resta de fracciones', 6))).toEqual(['Resta de fracciones'])
  })
  it('con la mitad bien, o una sola pregunta, no lo nombra', () => {
    expect(temasQueCostaron(de('Suma', 2), [...de('Suma', 2), ...de('Resta', 1)])).toEqual([])
  })
  it('a lo sumo dos, primero el peor', () => {
    expect(temasQueCostaron(de('A', 1), [...de('A', 2), ...de('B', 3), ...de('C', 2)])).toEqual(['B', 'C'])
  })
  it('sin nombre de tema no inventa nada', () => {
    expect(temasQueCostaron([], [{}, { topicName: ' ' }, { topicName: '' }])).toEqual([])
  })
})
