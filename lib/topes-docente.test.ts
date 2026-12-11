import { describe, expect, it } from 'vitest'
import { TOPES_DOCENTE, errorDeTopesDeCuestionario, errorDeTopesDePrograma, pesoValido } from './topes-docente'

const pregunta = { id: 'q', type: 'true_false', question: 'x', correctAnswer: true }

describe('errorDeTopesDeCuestionario', () => {
  it('acepta un cuestionario normal', () => {
    expect(errorDeTopesDeCuestionario({ title: 'Parcial', selectedTopics: [{ id: 't' }], questions: [pregunta] })).toBeNull()
  })
  it('rechaza más preguntas que el tope', () => {
    const questions = Array.from({ length: TOPES_DOCENTE.preguntas + 1 }, () => pregunta)
    expect(errorDeTopesDeCuestionario({ title: 'x', selectedTopics: [], questions })).toMatch(/preguntas/)
  })
  it('rechaza un título largo, pero no uno justo en el tope', () => {
    expect(errorDeTopesDeCuestionario({ title: 'a'.repeat(TOPES_DOCENTE.titulo), selectedTopics: [], questions: [pregunta] })).toBeNull()
    expect(errorDeTopesDeCuestionario({ title: 'a'.repeat(TOPES_DOCENTE.titulo + 1), selectedTopics: [], questions: [pregunta] })).toMatch(/título/)
  })
  it('rechaza demasiados temas', () => {
    const selectedTopics = Array.from({ length: TOPES_DOCENTE.temas + 1 }, (_, i) => ({ id: String(i) }))
    expect(errorDeTopesDeCuestionario({ title: 'x', selectedTopics, questions: [pregunta] })).toMatch(/temas/)
  })
  it('rechaza un cuerpo que pesa demasiado', () => {
    const grande = { ...pregunta, question: 'a'.repeat(TOPES_DOCENTE.bytesDelJson) }
    expect(errorDeTopesDeCuestionario({ title: 'x', selectedTopics: [], questions: [grande] })).toMatch(/pesa/)
  })
})

describe('errorDeTopesDePrograma', () => {
  const unidad = { id: 'u', name: 'U', topics: [{ id: 't', name: 'T' }] }
  it('acepta un programa normal', () => {
    expect(errorDeTopesDePrograma({ subjectName: 'Física', units: [unidad] })).toBeNull()
  })
  it('rechaza el nombre largo, las unidades de más y el peso', () => {
    expect(errorDeTopesDePrograma({ subjectName: 'a'.repeat(TOPES_DOCENTE.nombreDeMateria + 1), units: [unidad] })).toMatch(/nombre/)
    expect(errorDeTopesDePrograma({ subjectName: 'F', units: Array.from({ length: TOPES_DOCENTE.unidades + 1 }, () => unidad) })).toMatch(/unidades/)
    expect(errorDeTopesDePrograma({ subjectName: 'F', units: [{ ...unidad, name: 'a'.repeat(TOPES_DOCENTE.bytesDelJson) }] })).toMatch(/pesa/)
  })
})

describe('pesoValido', () => {
  it('deja un entero no negativo y descarta el resto', () => {
    expect(pesoValido(1234)).toBe(1234)
    expect(pesoValido('1234')).toBe(1234)
    expect(pesoValido('abc')).toBeNull()
    expect(pesoValido(-5)).toBeNull()
    expect(pesoValido(1.5)).toBeNull()
    expect(pesoValido(1e15)).toBeNull()
    expect(pesoValido(null)).toBeNull()
    expect(pesoValido(undefined)).toBeNull()
    expect(pesoValido('')).toBeNull()
  })
})
