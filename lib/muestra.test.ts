import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  NIVELES_DE_MUESTRA,
  PREGUNTAS_DE_MUESTRA,
  TIPOS_DE_MUESTRA,
  esNivelDeMuestra,
  nivelDeSegmento,
  preguntasDeMuestra,
  segmentoDeNivel,
} from './muestra'
import { isCorrectMultipleChoice, isCorrectNumeric, isCorrectTrueFalse } from './answer-grading'
import { normalizeQuestions } from './normalize-questions'

const TODAS = NIVELES_DE_MUESTRA.flatMap((n) => preguntasDeMuestra(n))

describe('AG8 · el cuestionario de muestra', () => {
  it('son 15 preguntas: 5 por nivel', () => {
    expect(NIVELES_DE_MUESTRA).toEqual(['Primario', 'Secundario', 'Superior'])
    for (const nivel of NIVELES_DE_MUESTRA) expect(PREGUNTAS_DE_MUESTRA[nivel]).toHaveLength(5)
    expect(TODAS).toHaveLength(15)
  })

  it('los ids no se repiten', () => {
    expect(new Set(TODAS.map((q) => q.id)).size).toBe(15)
  })

  it('cada pregunta tiene enunciado, tema y una explicación que explica', () => {
    for (const q of TODAS) {
      expect(q.question.trim().length, q.id).toBeGreaterThan(15)
      expect(q.topic.trim(), q.id).not.toBe('')
      expect(q.topicName.trim(), q.id).not.toBe('')
      expect(q.explanation.trim().length, q.id).toBeGreaterThan(40)
    }
  })

  it('sólo usa tipos que se corrigen sin IA (nada de short_answer ni ensayo)', () => {
    for (const q of TODAS) expect(TIPOS_DE_MUESTRA as readonly string[], q.id).toContain(q.type)
  })

  it('cada nivel varía los tipos (al menos tres distintos)', () => {
    for (const nivel of NIVELES_DE_MUESTRA) {
      expect(new Set(preguntasDeMuestra(nivel).map((q) => q.type)).size, nivel).toBeGreaterThanOrEqual(3)
    }
  })

  it('la respuesta correcta es válida para el motor, según el tipo', () => {
    for (const q of TODAS) {
      if (q.type === 'multiple_choice') {
        expect(q.options, q.id).toHaveLength(4)
        expect(new Set(q.options.map((o) => o.trim().toLowerCase())).size, q.id).toBe(4)
        expect(Number.isInteger(q.correctAnswer), q.id).toBe(true)
        expect(q.correctAnswer, q.id).toBeGreaterThanOrEqual(0)
        expect(q.correctAnswer, q.id).toBeLessThan(q.options.length)
        expect(isCorrectMultipleChoice(q, q.correctAnswer), q.id).toBe(true)
        expect(isCorrectMultipleChoice(q, (q.correctAnswer + 1) % 4), q.id).toBe(false)
      } else if (q.type === 'true_false') {
        expect(typeof q.correctAnswer, q.id).toBe('boolean')
        expect(isCorrectTrueFalse(q, q.correctAnswer), q.id).toBe(true)
        expect(isCorrectTrueFalse(q, !q.correctAnswer), q.id).toBe(false)
      } else if (q.type === 'numeric') {
        expect(Number.isFinite(q.correctAnswer), q.id).toBe(true)
        expect(isCorrectNumeric(q, q.correctAnswer, String(q.correctAnswer)), q.id).toBe(true)
        expect(isCorrectNumeric(q, q.correctAnswer + 1, String(q.correctAnswer + 1)), q.id).toBe(false)
      }
    }
  })

  it('la correcta no cae siempre en el mismo lugar', () => {
    for (const nivel of NIVELES_DE_MUESTRA) {
      const verdaderas = preguntasDeMuestra(nivel).filter((q) => q.type === 'true_false')
      if (verdaderas.length > 1) expect(new Set(verdaderas.map((q) => q.type === 'true_false' && q.correctAnswer)).size).toBe(2)
    }
    const posiciones = TODAS.flatMap((q) => (q.type === 'multiple_choice' ? [q.correctAnswer] : []))
    expect(new Set(posiciones).size).toBeGreaterThanOrEqual(2)
  })

  it('el motor las acepta tal cual (normalizeQuestions no descarta ni cambia ninguna)', () => {
    const normalizadas = normalizeQuestions(TODAS)
    expect(normalizadas).toHaveLength(15)
    expect(normalizadas.map((q) => q.type)).toEqual(TODAS.map((q) => q.type))
  })

  it('en voseo: ninguna usa el «tú» ni el imperativo en tuteo', () => {
    for (const q of TODAS) {
      const texto = `${q.question} ${q.explanation}`.toLowerCase()
      expect(texto, q.id).not.toMatch(/(^|[^a-záéíóúñ])(tienes|puedes|calcula|resuelve|escribe|elige)([^a-záéíóúñ]|$)/)
    }
  })

  it('los niveles se reconocen y se pasan de ida y vuelta a la URL', () => {
    expect(esNivelDeMuestra('Primario')).toBe(true)
    expect(esNivelDeMuestra('Terciario')).toBe(false)
    expect(esNivelDeMuestra(undefined)).toBe(false)
    for (const n of NIVELES_DE_MUESTRA) expect(nivelDeSegmento(segmentoDeNivel(n))).toBe(n)
    expect(nivelDeSegmento('nada')).toBeNull()
  })
})

describe('AG8 · la muestra no llama a ningún modelo (costo cero)', () => {
  const archivos = [
    'lib/muestra.ts',
    'components/muestra/cuestionario-de-muestra.tsx',
    'app/(entrada)/probar/page.tsx',
    'app/(entrada)/probar/[nivel]/page.tsx',
  ]

  for (const archivo of archivos) {
    it(`${archivo} no importa IA ni hace pedidos de red`, () => {
      const fuente = readFileSync(join(process.cwd(), archivo), 'utf8')
      const importa = [...fuente.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1])
      for (const modulo of importa) {
        expect(modulo, `${archivo} importa ${modulo}`).not.toMatch(/(^|\/)(ai|@ai-sdk\/.*|ai-guard|ai-usage|ai-model|modelos-ia|quiz-generation|ai-rate-limit)$/)
        expect(modulo, `${archivo} importa ${modulo}`).not.toMatch(/google|gemini|anthropic|openai/i)
      }
      expect(fuente).not.toMatch(/fetch\(/)
      expect(fuente).not.toMatch(/\/api\//)
      expect(fuente).not.toMatch(/generateText|generateObject|streamText/)
    })
  }

  it('el motor de respuesta que reusa (AnswerInput) tampoco pide nada en la muestra: las tres clases son locales', () => {
    // short_answer es el único tipo que corrige con IA, y la muestra no lo usa.
    expect(TODAS.some((q) => q.type === 'short_answer')).toBe(false)
  })
})
