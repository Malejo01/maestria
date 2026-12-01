/**
 * AG8 · Las 8 preguntas de la muestra con cuenta se recalculan acá, de forma
 * independiente, para que editar un enunciado o una opción no deje una
 * respuesta marcada que ya no es la correcta.
 */
import { describe, expect, it } from 'vitest'
import { NIVELES_DE_MUESTRA, preguntasDeMuestra } from '@/lib/muestra'
import type { Question } from '@/lib/types'

const TODAS = NIVELES_DE_MUESTRA.flatMap((n) => preguntasDeMuestra(n))
const por = (id: string): Question => {
  const q = TODAS.find((x) => x.id === id)
  if (!q) throw new Error(`falta la pregunta ${id}`)
  return q
}

/** Texto de la opción marcada como correcta. */
function marcada(q: Question): string {
  if (q.type !== 'multiple_choice') throw new Error(`${q.id} no es de opciones`)
  return q.options[q.correctAnswer]
}

describe('AG8 · las cuentas de la muestra', () => {
  it('numéricas: la respuesta marcada es la que da la cuenta del enunciado', () => {
    const esperadas: Record<string, number> = {
      'muestra-primario-3': 5 * 12, // 5 cajas de 12 lápices
      'muestra-secundario-2': 2000 - 0.15 * 2000, // 15 % de descuento sobre $2000
      'muestra-secundario-5': 36 / 4, // lado del cuadrado de perímetro 36
      'muestra-superior-2': 5 * 7.4 - (6 + 8 + 7 + 9), // quinta nota
      'muestra-superior-5': Math.round(10000 * 1.1 * 1.1), // interés compuesto, 2 años
    }
    for (const [id, valor] of Object.entries(esperadas)) {
      const q = por(id)
      expect(q.type, id).toBe('numeric')
      if (q.type === 'numeric') expect(q.correctAnswer, id).toBeCloseTo(valor, 6)
    }
  })

  it('opciones: la marcada es la que da la cuenta', () => {
    expect(marcada(por('muestra-primario-1'))).toBe(String(24 / 6))
    expect(marcada(por('muestra-secundario-1'))).toBe(`x = ${(17 - 5) / 2}`)
    expect(marcada(por('muestra-secundario-4'))).toBe(`${150 / 2} km/h`)
    expect(marcada(por('muestra-superior-1'))).toBe('3x²')
  })

  it('verdadero o falso con cuenta: primario-2 (7 > 5 + 3) es falso', () => {
    const q = por('muestra-primario-2')
    expect(q.type === 'true_false' && q.correctAnswer).toBe(7 > 5 + 3)
  })

  it('cada enunciado numérico menciona los datos que usa la cuenta', () => {
    expect(por('muestra-primario-3').question).toMatch(/12/)
    expect(por('muestra-secundario-2').question).toMatch(/2000/)
    expect(por('muestra-secundario-2').question).toMatch(/15/)
    expect(por('muestra-secundario-5').question).toMatch(/36/)
    expect(por('muestra-superior-2').question).toMatch(/7,4/)
    expect(por('muestra-superior-5').question).toMatch(/10000/)
  })
})
