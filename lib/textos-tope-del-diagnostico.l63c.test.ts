import { describe, expect, it } from 'vitest'
import { AUTODIDACTA } from './textos'

/** L63 · El tope del diagnóstico con el pase sin venderse: dice cuántos hizo y cuándo vuelven, sin el pase. */
describe('topeDelBasico.diagnosticoSinPase', () => {
  const T = AUTODIDACTA.topeDelBasico
  it.each([
    [1, 'Ya hiciste 1 diagnóstico gratis de este mes en esta materia. Se renueva el 1 de febrero.'],
    [2, 'Ya hiciste 2 diagnósticos gratis de este mes en esta materia. Se renuevan el 1 de febrero.'],
  ])('con cupo %i', (cupo, texto) => {
    expect(T.diagnosticoSinPase(cupo, '1 de febrero')).toBe(texto)
    expect(T.diagnosticoSinPase(cupo, '1 de febrero')).not.toContain('pase')
  })
})
