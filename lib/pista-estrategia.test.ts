import { describe, expect, it } from 'vitest'
import { esDePuroRecuerdo, mandaAMaterialQueNoExiste, pistaDeEstrategia, pistaRevelaLaRespuesta } from './pista'
import type { Question } from './types'

const base = { id: 'q1', topic: 't', topicName: 'Tema', explanation: '' }

describe('AM2 · esDePuroRecuerdo', () => {
  const mc = (question: string, bloom?: string) =>
    ({ ...base, type: 'multiple_choice', question, options: ['a', 'b', 'c', 'd'], correctAnswer: 0, ...(bloom ? { bloom } : {}) }) as Question

  it('verdadero/falso siempre', () => {
    expect(esDePuroRecuerdo({ ...base, type: 'true_false', question: 'El Sol es una estrella.', correctAnswer: true } as Question)).toBe(true)
  })
  it('el nivel de Bloom manda cuando la pregunta lo trae', () => {
    expect(esDePuroRecuerdo(mc('Una pregunta cualquiera', 'Recordar'))).toBe(true)
    expect(esDePuroRecuerdo(mc('¿Quién escribió el Martín Fierro?', 'Aplicar'))).toBe(false)
    expect(esDePuroRecuerdo(mc('¿Quién escribió el Martín Fierro?', 'análisis'))).toBe(false)
  })
  it('sin Bloom, un dato de memoria sí', () => {
    expect(esDePuroRecuerdo(mc('¿Cuál es la capital de la provincia de Córdoba?'))).toBe(true)
    expect(esDePuroRecuerdo(mc('¿Quién formuló la teoría del desarrollo cognitivo en estadios?'))).toBe(true)
    expect(esDePuroRecuerdo(mc('¿En qué año fue la Revolución de Mayo?'))).toBe(true)
    expect(esDePuroRecuerdo(mc('¿Qué organela celular contiene la clorofila?'))).toBe(true)
  })
  it('sin Bloom, razonar o calcular no', () => {
    expect(esDePuroRecuerdo(mc('¿Cuánto es 6 × 7?'))).toBe(false)
    expect(esDePuroRecuerdo(mc('Explicá por qué las plantas necesitan luz.'))).toBe(false)
    expect(esDePuroRecuerdo(mc('¿Cuál es el resultado de x² − 9 factorizado?'))).toBe(false)
    expect(esDePuroRecuerdo(mc('Elegí la opción que completa la oración.'))).toBe(false)
  })
  it('las numéricas nunca', () => {
    expect(esDePuroRecuerdo({ ...base, type: 'numeric', question: '¿Cuándo vale 2 + 2?', correctAnswer: 4 } as Question)).toBe(false)
  })
})

describe('AM2 · pistaDeEstrategia', () => {
  const de = (tipo: string, extra: object) => ({ ...base, type: tipo, ...extra }) as Question
  const tipos = [
    de('true_false', { question: 'La Tierra es plana.', correctAnswer: false }),
    de('multiple_choice', { question: '¿Capital de Francia?', options: ['París', 'Roma'], correctAnswer: 0 }),
    de('numeric', { question: '¿Cuánto es 3 + 4?', correctAnswer: 7 }),
    de('short_answer', { question: '¿Cómo se llama el planeta donde vivimos?', acceptedAnswers: ['Tierra'] }),
  ]
  const conId = (q: Question, i: number) => ({ ...q, id: `q${i}` }) as Question

  it('ninguna variante regala ni manda a material que no existe, en ningún tipo', () => {
    for (const q of tipos) {
      const variantes = new Set(Array.from({ length: 60 }, (_, i) => pistaDeEstrategia(conId(q, i))))
      for (const p of variantes) {
        expect(p.length).toBeGreaterThan(20)
        expect(pistaRevelaLaRespuesta(p, q), `${q.type}: ${p}`).toBe(false)
        expect(mandaAMaterialQueNoExiste(p), `${q.type}: ${p}`).toBe(false)
      }
    }
  })

  it('V/F y opción múltiple tienen variantes, y la elección depende del id', () => {
    for (const q of [tipos[0], tipos[1]]) {
      const vistas = new Set(Array.from({ length: 60 }, (_, i) => pistaDeEstrategia(conId(q, i))))
      expect(vistas.size).toBeGreaterThanOrEqual(2)
      expect(pistaDeEstrategia(conId(q, 7))).toBe(pistaDeEstrategia(conId(q, 7)))
    }
  })

  it('las de V/F no se inclinan a verdadero ni a falso', () => {
    for (let i = 0; i < 60; i++) {
      expect(pistaDeEstrategia(conId(tipos[0], i))).not.toMatch(/\b(es falsa|es verdadera|probablemente (falsa|verdadera))\b/i)
    }
  })
})

