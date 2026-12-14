import { describe, expect, it } from 'vitest'
import { TOPES_DOCENTE, errorDeTopesDeCuestionario, errorDeTopesDePrograma, pesoValido, recortarTitulo } from './topes-docente'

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
    const grande = { ...pregunta, question: 'a'.repeat(TOPES_DOCENTE.caracteresDelJson) }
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
    expect(errorDeTopesDePrograma({ subjectName: 'F', units: [{ ...unidad, name: 'a'.repeat(TOPES_DOCENTE.caracteresDelJson) }] })).toMatch(/pesa/)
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

describe('LS273b · edición: cada campo sólo si viene, y lo viejo no se bloquea si no crece', () => {
  it('un pedido que sólo trae preguntas no mide el título', () => {
    expect(errorDeTopesDeCuestionario({ questions: [pregunta] }, { title: 'a'.repeat(200) })).toBeNull()
  })
  it('un título viejo largo entra sólo si es el mismo reenviado; otro, aunque no sea más largo, no', () => {
    const previo = { title: 'a'.repeat(150) }
    expect(errorDeTopesDeCuestionario({ title: 'a'.repeat(150) }, previo)).toBeNull()
    expect(errorDeTopesDeCuestionario({ title: 'b'.repeat(150) }, previo)).toMatch(/título/)
    expect(errorDeTopesDeCuestionario({ title: 'a'.repeat(151) }, previo)).toMatch(/título/)
  })
  it('un cuestionario viejo con más de 100 preguntas entra si no crece, y no si crece', () => {
    const cien = Array.from({ length: 120 }, () => pregunta)
    expect(errorDeTopesDeCuestionario({ questions: cien }, { preguntas: 120 })).toBeNull()
    expect(errorDeTopesDeCuestionario({ questions: [...cien, pregunta] }, { preguntas: 120 })).toMatch(/preguntas/)
  })
  it('el peso viejo pasado de largo entra si no crece', () => {
    const grande = [{ ...pregunta, question: 'a'.repeat(TOPES_DOCENTE.caracteresDelJson) }]
    const largo = JSON.stringify(grande).length
    expect(errorDeTopesDeCuestionario({ questions: grande }, { caracteresDePreguntas: largo })).toBeNull()
    expect(errorDeTopesDeCuestionario({ questions: grande }, { caracteresDePreguntas: largo - 10 })).toMatch(/pesa/)
  })
  it('los temas: el peso viejo pasado entra si no crece', () => {
    const temas = [{ id: 't', name: 'a'.repeat(TOPES_DOCENTE.caracteresDelJson) }]
    const largo = JSON.stringify(temas).length
    expect(errorDeTopesDeCuestionario({ selectedTopics: temas }, { caracteresDeTemas: largo })).toBeNull()
    expect(errorDeTopesDeCuestionario({ selectedTopics: temas }, { caracteresDeTemas: largo - 10 })).toMatch(/pesa/)
  })
  it('materia: nombre viejo largo que no crece entra', () => {
    expect(errorDeTopesDePrograma({ units: [] }, { nombreDeMateria: 'a'.repeat(200) })).toBeNull()
    expect(errorDeTopesDePrograma({ subjectName: 'a'.repeat(200) }, { nombreDeMateria: 'a'.repeat(200) })).toBeNull()
    expect(errorDeTopesDePrograma({ subjectName: 'a'.repeat(201) }, { nombreDeMateria: 'a'.repeat(200) })).toMatch(/nombre/)
  })
})

describe('recortarTitulo', () => {
  it('nunca pasa del tope del título', () => {
    expect(recortarTitulo('a'.repeat(300))).toHaveLength(TOPES_DOCENTE.titulo)
    expect(recortarTitulo('corto')).toBe('corto')
  })
})
