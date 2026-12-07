import { describe, expect, it } from 'vitest'
import { compararConEsperadas } from './medir-extraer-examenes'

describe('medir-extraer-examenes · comparación', () => {
  it('cuenta tipo y clave bien, y no castiga lo que quedó sin clave', () => {
    const r = compararConEsperadas(
      [
        { tipo: 'multiple_choice', pregunta: { correctAnswer: 1 }, revisar: [] },
        { tipo: 'multiple_choice', pregunta: { correctAnswer: 0 }, revisar: [] },
        { tipo: 'true_false', pregunta: { correctAnswer: true }, revisar: ['sin_clave'] },
      ],
      [
        { tipo: 'multiple_choice', correcta: 1 },
        { tipo: 'multiple_choice', correcta: 2 },
        { tipo: 'true_false', correcta: true },
        { tipo: 'numeric', correcta: 9 },
      ],
    )
    expect(r).toEqual({ esperadas: 4, extraidas: 3, tipoOk: 3, claveOk: 1, sinClave: 1 })
  })
})
