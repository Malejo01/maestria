import { describe, expect, it } from 'vitest'
import { armarEnPapel, letra } from './pregunta-en-papel'
import { preguntaEnTema } from './examen-ab'
import { preguntaDeLaTarea } from './tarea-impresa'

const ordenar = { type: 'ordering', question: 'Ordená', items: ['Mezclar', 'Hornear', 'Mezclar', 'Servir', 'Hornear'] }
const unir = {
  type: 'matching',
  question: 'Uní',
  pairs: [
    { left: 'a', right: 'igual' },
    { left: 'b', right: 'igual' },
    { left: 'c', right: 'otro' },
  ],
  distractors: ['igual'],
}

describe('armado en papel con textos repetidos (AQ5)', () => {
  for (const [nombre, armar] of [
    ['examen', (q: Record<string, unknown>, s: string) => preguntaEnTema(q, 1, s)],
    ['tarea', (q: Record<string, unknown>, s: string) => preguntaDeLaTarea(q, 1, s)],
  ] as const) {
    it(`${nombre}: ordenar con pasos repetidos da una letra distinta por paso`, () => {
      for (const s of ['s1', 's2', 's3', 's4']) {
        const p = armar(ordenar, s)
        const letras = p.correcta.split(' → ')
        expect(letras).toHaveLength(5)
        expect(new Set(letras).size).toBe(5)
        // Seguir la clave reconstruye el orden de la respuesta.
        if (p.papel.forma !== 'ordenar') throw new Error('forma')
        const pasos = p.papel.pasos
        expect(letras.map((l) => pasos[l.charCodeAt(0) - 65])).toEqual(ordenar.items)
      }
    })
    it(`${nombre}: unir con derechas repetidas apunta a una posición propia de cada par`, () => {
      const p = armar(unir, 'x')
      if (p.papel.forma !== 'unir') throw new Error('forma')
      const { izquierda, derecha } = p.papel
      expect(derecha).toHaveLength(4)
      const letras = p.correcta.split(' · ').map((c) => c.split(' → ')[1])
      expect(new Set(letras).size).toBe(3)
      letras.forEach((l, i) => {
        const par = unir.pairs.find((x) => x.left === izquierda[i])!
        expect(derecha[l.charCodeAt(0) - 65]).toBe(par.right)
      })
    })
  }
  it('armarEnPapel: sin barajar la izquierda queda en el orden de la app', () => {
    expect(armarEnPapel(unir, 1, 's', { barajarIzquierda: false }).papel).toMatchObject({ izquierda: ['a', 'b', 'c'] })
  })
  it('letra', () => expect(letra(0)).toBe('A'))
})
