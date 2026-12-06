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

// Valores de referencia calculados con lib/examen-ab.ts de antes de AQ5 (origin/tanda-aq/integracion):
// las hojas ya impresas tienen que reproducirse igual con la misma semilla.
const DEFINICIONES: Record<string, unknown>[] = [
  { type: 'multiple_choice', question: 'q', options: ['a', 'b', 'c', 'd'], correctAnswer: 2 },
  { type: 'multiple_response', question: 'q', options: ['a', 'b', 'c', 'd'], correctAnswers: [0, 3] },
  { type: 'matching', question: 'q', pairs: [{ left: 'a', right: '1' }, { left: 'b', right: '2' }, { left: 'c', right: '3' }, { left: 'd', right: '4' }], distractors: ['5'] },
  { type: 'ordering', question: 'q', items: ['uno', 'dos', 'tres', 'cuatro', 'cinco'] },
  { type: 'gapselect', question: 'q', text: 'x [[1]] y [[2]]', choices: ['p', 'q', 'r'] },
]
const REFERENCIA = [{"papel":{"forma":"opciones","opciones":["c","a","b","d"],"varias":false},"correcta":"A. c"},{"papel":{"forma":"opciones","opciones":["d","c","b","a"],"varias":true},"correcta":"A) d · D) a"},{"papel":{"forma":"unir","izquierda":["d","c","b","a"],"derecha":["2","4","5","1","3"]},"correcta":"1 → B · 2 → E · 3 → A · 4 → D"},{"papel":{"forma":"ordenar","pasos":["cinco","tres","cuatro","uno","dos"]},"correcta":"D → E → B → C → A"},{"papel":{"forma":"huecos","texto":"x (1) __________ y (2) __________","banco":["p","r","q"]},"correcta":"(1) p · (2) q"}]

describe('permutaciones de referencia (AQ5)', () => {
  DEFINICIONES.forEach((def, i) => {
    it('examen A, pregunta ' + (i + 1) + ' (' + String(def.type) + '): igual que antes del cambio', () => {
      const p = preguntaEnTema(def, i + 1, 'ref:A:' + i)
      expect({ papel: p.papel, correcta: p.correcta }).toEqual(REFERENCIA[i])
    })
  })
})
