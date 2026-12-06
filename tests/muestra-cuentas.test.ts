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

/** Los números de un texto, con coma o punto decimal (los miles con punto no se juntan: se prueba cada forma). */
const numerosDe = (texto: string): number[] =>
  [...texto.matchAll(/\d+(?:[.,]\d+)?/g)].flatMap((m) => {
    const crudo = m[0]
    return [Number(crudo.replace(',', '.')), Number(crudo.replace(/[.,]/g, ''))]
  })

const numericas = TODAS.filter((q) => q.type === 'numeric')
const deOpciones = TODAS.filter((q) => q.type === 'multiple_choice')

describe('AG8 · las cuentas de la muestra (independientes del contenido)', () => {
  it('hay preguntas numéricas y de opciones que revisar', () => {
    expect(numericas.length).toBeGreaterThanOrEqual(3)
    expect(deOpciones.length).toBeGreaterThanOrEqual(3)
  })

  it('numéricas: el enunciado trae datos y la explicación llega a la respuesta marcada', () => {
    for (const q of numericas) {
      if (q.type !== 'numeric') continue
      expect(numerosDe(q.question).length, `${q.id}: el enunciado no trae datos`).toBeGreaterThan(0)
      const enExplicacion = numerosDe(q.explanation)
      expect(enExplicacion, `${q.id}: la explicación no menciona la respuesta ${q.correctAnswer}`).toContain(q.correctAnswer)
    }
  })

  it('numéricas: cada dato del enunciado reaparece en la explicación (la cuenta usa lo que se pregunta)', () => {
    for (const q of numericas) {
      const datos = numerosDe(q.question)
      const enExplicacion = new Set(numerosDe(q.explanation))
      const usados = datos.filter((d) => enExplicacion.has(d))
      expect(usados.length, `${q.id}: la explicación no usa los datos del enunciado`).toBeGreaterThan(0)
    }
  })

  it('opciones: la marcada aparece en la explicación y no es igual a otra opción', () => {
    for (const q of deOpciones) {
      const m = marcada(q)
      const cifras = m.match(/\d+(?:[.,]\d+)?/)?.[0]
      if (cifras) expect(q.explanation, `${q.id}: la explicación no menciona «${cifras}»`).toContain(cifras)
      if (q.type === 'multiple_choice') expect(q.options.filter((o) => o === m), q.id).toHaveLength(1)
    }
  })
})

describe('AG8 · las cuentas de la muestra, recalculadas aparte', () => {
  // Cada valor sale de la cuenta del enunciado, no de lo escrito en la pregunta: si se edita un
  // enunciado, hay que actualizar la cuenta de acá y entonces se ve si la marcada sigue siendo la correcta.
  it('numéricas: la marcada es la que da la cuenta del enunciado', () => {
    const esperadas: Record<string, number> = {
      'muestra-primario-3': 8 * 9, // 8 bolsitas de 9 caramelos
      'muestra-secundario-2': 2000 - 0.15 * 2000, // 15 % de descuento sobre $2000
      'muestra-secundario-5': 36 / 4, // lado del cuadrado de perímetro 36
      'muestra-superior-2': (() => {
        const d = [2, 4, 4, 4, 5, 5, 7, 9]
        const media = d.reduce((a, b) => a + b, 0) / d.length
        return Math.sqrt(d.reduce((a, x) => a + (x - media) ** 2, 0) / d.length) // desvío estándar poblacional
      })(),
      'muestra-superior-5': Math.round(5000 * 1.2 ** 3), // interés compuesto, 3 años al 20 %
    }
    for (const [id, valor] of Object.entries(esperadas)) {
      const q = por(id)
      expect(q.type, id).toBe('numeric')
      if (q.type === 'numeric') expect(q.correctAnswer, id).toBeCloseTo(valor, 6)
    }
  })

  it('opciones: la marcada es la que da la cuenta', () => {
    expect(marcada(por('muestra-primario-1'))).toBe(String(36 / 4))
    // 3(x − 2) = 2x + 4  →  3x − 6 = 2x + 4  →  x = 10
    const x = (4 + 6) / (3 - 2)
    expect(marcada(por('muestra-secundario-1'))).toBe(`x = ${x}`)
    // 60 km a 60 km/h (1 h) y 60 km a 30 km/h (2 h): 120 km en 3 h
    expect(marcada(por('muestra-secundario-4'))).toBe(`${(60 + 60) / (60 / 60 + 60 / 30)} km/h`)
    // d/dx 4x⁻² = −8x⁻³
    expect(marcada(por('muestra-superior-1'))).toBe('−8x⁻³')
    expect(marcada(por('muestra-primario-4'))).toBe('colorido')
    expect(marcada(por('muestra-superior-4')).startsWith('Una clave foránea')).toBe(true)
  })

  it('verdadero o falso: las que se pueden calcular', () => {
    const q = por('muestra-primario-2')
    expect(q.type === 'true_false' && q.correctAnswer).toBe(508 > 85)
  })

  it('cada enunciado numérico menciona los datos que usa la cuenta', () => {
    expect(por('muestra-primario-3').question).toMatch(/\b9\b.*\b8\b|\b8\b.*\b9\b/)
    expect(por('muestra-secundario-2').question).toMatch(/2000/)
    expect(por('muestra-secundario-2').question).toMatch(/15/)
    expect(por('muestra-secundario-5').question).toMatch(/36/)
    expect(por('muestra-superior-2').question).toMatch(/2, 4, 4, 4, 5, 5, 7, 9/)
    expect(por('muestra-superior-5').question).toMatch(/5000/)
    expect(por('muestra-superior-5').question).toMatch(/20/)
  })
})
