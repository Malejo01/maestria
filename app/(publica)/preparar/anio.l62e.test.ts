import { describe, expect, it } from 'vitest'
import { PREPARAR } from '@/lib/textos'

/** El año de la carrera se escribe como en el portal: «1.er año», no «1.º año». */
describe('PREPARAR.programa.carreraDe', () => {
  it.each([
    [1, 'Tecnicatura · 1.er año'],
    [2, 'Tecnicatura · 2.º año'],
    [3, 'Tecnicatura · 3.er año'],
    [null, 'Tecnicatura'],
  ])('año %s', (anio, esperado) => {
    expect(PREPARAR.programa.carreraDe('Tecnicatura', anio)).toBe(esperado)
  })
})
