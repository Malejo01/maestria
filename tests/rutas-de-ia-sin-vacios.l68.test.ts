/**
 * L68-1 · Las rutas de IA se defienden solas: un pedido vacío o pasado de largo es un 400 antes del guard, sin fila de uso ni
 * llamada al modelo. Con la IA simulada.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mandar } from '@/tests/ayudas/contrato-ia'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

const rechazado = { status: 400, guardias: 0, llamadas: 0 }
const LARGO = 'x'.repeat(1001)

const cuestionario = { subject: 'Historia', topics: [{ id: 't1', name: 'Revolución de Mayo' }], mode: 'practico', questionCount: 3, nivel: 'Secundario', grado: '4º Año' }
const corta = { question: '¿Qué pasó en 1810?', acceptedAnswers: ['la Revolución de Mayo'], studentAnswer: 'empezó un gobierno propio en Buenos Aires', materia: 'Historia' }
const explicacion = { question: '¿Cuándo fue la Revolución de Mayo?', questionType: 'multiple_choice', selectedText: '1816', correctText: '1810', topic: 'Revolución de Mayo', subject: 'Historia' }

describe('L68-1 · generate-quiz', () => {
  it('control: el pedido entero llega al modelo', async () => {
    expect((await mandar('/api/generate-quiz', cuestionario)).llamadas).toBeGreaterThan(0)
  })

  it.each([
    ['sin temas', { topics: [] }],
    ['un tema sin nombre', { topics: [{ id: 't1', name: '  ' }] }],
    ['modo vacío', { mode: ' ' }],
    ['un nivel larguísimo', { nivel: LARGO }],
    ['un año larguísimo', { grado: LARGO }],
    ['una dificultad larguísima', { difficulty: LARGO }],
  ])('%s: 400 sin guard', async (_, cambio) => {
    expect(await mandar('/api/generate-quiz', { ...cuestionario, ...cambio })).toEqual(rechazado)
  })
})

describe('L68-1 · grade-short-answer', () => {
  it('control: el pedido entero llega al modelo, también sin materia', async () => {
    expect((await mandar('/api/quiz/grade-short-answer', corta)).llamadas).toBeGreaterThan(0)
    expect((await mandar('/api/quiz/grade-short-answer', { ...corta, materia: undefined })).llamadas).toBeGreaterThan(0)
  })

  it.each([
    ['una materia larguísima', { materia: LARGO }],
    ['una materia que no es un texto', { materia: { a: 1 } }],
    ['la pregunta vacía', { question: '  ' }],
    ['la respuesta vacía', { studentAnswer: ' ' }],
    ['sin ninguna respuesta aceptada', { acceptedAnswers: [] }],
  ])('%s: 400 sin guard', async (_, cambio) => {
    expect(await mandar('/api/quiz/grade-short-answer', { ...corta, ...cambio })).toEqual(rechazado)
  })
})

describe('L68-1 · explain-error y la pista', () => {
  it('control: la explicación entera llega al modelo', async () => {
    expect((await mandar('/api/explain-error', explicacion)).llamadas).toBeGreaterThan(0)
  })

  it.each([
    ['sin la pregunta', { question: undefined }],
    ['la pregunta vacía', { question: ' ' }],
    ['un nivel larguísimo', { nivel: LARGO }],
    ['un año larguísimo', { grado: LARGO }],
  ])('explicación %s: 400 sin guard', async (_, cambio) => {
    expect(await mandar('/api/explain-error', { ...explicacion, ...cambio })).toEqual(rechazado)
  })

  it('pista de una pregunta sin enunciado: 400 sin guard', async () => {
    const pedido = { question: { id: 'q1', type: 'short_answer', question: '  ', acceptedAnswers: ['a'] }, contexto: {}, materia: 'Historia' }
    expect(await mandar('/api/quiz/pista', pedido)).toEqual(rechazado)
  })
})
