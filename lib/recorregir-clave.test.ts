import { describe, expect, it } from 'vitest'
import { construirRespuesta } from '@/lib/construir-respuesta'
import { clavesCambiadas } from '@/lib/clave-cambiada'
import { OTRA_VERSION, recorregirFila as recorregir, type FilaPorRecorregir, type FilaRecorregida } from '@/lib/recorregir-clave'
import { payloadDeRespuesta } from '@/lib/tipos-moodle'
import type { AnswerSelection } from '@/components/quiz-answer-inputs'
import type { Question } from '@/lib/types'

/** Para mirar los campos de la que sí se recorrige. */
const recorregirFila = (f: FilaPorRecorregir, q: Question) => recorregir(f, q) as FilaRecorregida | null
const comun = { id: 'q1', topic: 't', topicName: 'Tema', question: '¿Cuánto es 2 + 2?', explanation: 'Se suma.' }
const mc = (correctAnswer: number, extra = {}) => ({ ...comun, type: 'multiple_choice', options: ['3', '4', '5', '6'], correctAnswer, ...extra }) as unknown as Question
const fila = (f: Partial<FilaPorRecorregir>): FilaPorRecorregir => ({
  question_text: comun.question, question_type: 'multiple_choice', options: null, selected_answer: null, correct_answer: null,
  answer_payload: null, is_correct: false, explanation: comun.explanation, ...f,
})
/** La fila de un tipo como en Moodle, armada como la arma save-result. */
const filaMoodle = (q: Question, s: AnswerSelection, ok: boolean) =>
  fila({ question_type: q.type, answer_payload: payloadDeRespuesta(construirRespuesta(q, s, ok)), is_correct: ok })

describe('clavesCambiadas', () => {
  it('toma la que cambió solo de correcta y cuenta aparte la que cambió también lo que se lee', () => {
    expect([...clavesCambiadas([mc(0)], [mc(1)]).recorregibles.keys()]).toEqual(['q1'])
    expect(clavesCambiadas([mc(0)], [mc(1, { question: '¿Cuánto es 2 + 3?' })])).toMatchObject({ distintas: 1 })
    expect(clavesCambiadas([mc(0)], [mc(1, { options: ['3', '4', '5', '7'] })]).distintas).toBe(1)
    expect(clavesCambiadas([mc(0, { grafico: { a: 1 } })], [mc(1, { grafico: { a: 2 } })]).distintas).toBe(1)
  })
  it('no cuenta la que no cambió, la nueva, la quitada ni la larga', () => {
    const larga = (criterio: string) => ({ ...comun, type: 'essay', rubrica: [{ criterio, puntos: 1 }] }) as unknown as Question
    for (const [a, b] of [[[mc(1)], [mc(1)]], [[], [mc(1)]], [[mc(1)], []], [[larga('A')], [larga('B')]]] as [Question[], Question[]][]) {
      const r = clavesCambiadas(a, b)
      expect(r.recorregibles.size + r.distintas).toBe(0)
    }
  })
})

describe('recorregirFila', () => {
  const guardada = (selected: number, ok: boolean) => fila({ options: ['3', '4', '5', '6'], selected_answer: selected, correct_answer: 0, is_correct: ok })

  it('opción múltiple: sube quien había elegido la buena y baja quien había elegido la vieja', () => {
    expect(recorregirFila(guardada(1, false), mc(1))).toMatchObject({ isCorrect: true, correctAnswer: 1, payload: { claveCorregida: true } })
    expect(recorregirFila(guardada(0, true), mc(1))).toMatchObject({ isCorrect: false, correctAnswer: 1, payload: { claveCorregida: true } })
  })
  it('quien sigue mal igual pasa a ver la correcta nueva', () => {
    // Su nota no se movió: no lleva la marca.
    expect(recorregirFila(guardada(2, false), mc(1))).toMatchObject({ isCorrect: false, correctAnswer: 1, payload: null })
  })
  it('repetirlo no cambia nada', () => {
    expect(recorregirFila({ ...guardada(1, true), correct_answer: 1 }, mc(1))).toBeNull()
  })
  it('no toca una fila de otra versión de la pregunta, de otro tipo ni sin calificar', () => {
    expect(recorregirFila({ ...guardada(1, false), question_text: 'Otra' }, mc(1))).toBe(OTRA_VERSION)
    expect(recorregirFila({ ...guardada(1, false), options: ['4', '3', '5', '6'] }, mc(1))).toBe(OTRA_VERSION)
    expect(recorregirFila({ ...guardada(1, false), question_type: 'numeric' }, mc(1))).toBe(OTRA_VERSION)
    expect(recorregirFila({ ...guardada(1, false), is_correct: null }, mc(1))).toBe(OTRA_VERSION)
  })
  it('verdadero o falso', () => {
    const q = { ...comun, type: 'true_false', correctAnswer: true } as unknown as Question
    const f = fila({ question_type: 'true_false', answer_payload: { selectedAnswer: true, correctAnswer: false } })
    expect(recorregirFila(f, q)).toMatchObject({ isCorrect: true, payload: { selectedAnswer: true, correctAnswer: true } })
  })
  it('numérica: también cuando lo que cambia es la tolerancia, y conserva lo escrito', () => {
    const q = { ...comun, type: 'numeric', correctAnswer: 3.14, tolerance: 0.05 } as unknown as Question
    const f = fila({ question_type: 'numeric', answer_payload: { selectedValue: 3.1, selectedText: '3,1', correctAnswer: 3.14, tolerance: null } })
    expect(recorregirFila(f, q)).toMatchObject({ isCorrect: true, payload: { selectedText: '3,1', tolerance: 0.05 } })
  })
  it('varias correctas', () => {
    const q = (c: number[]) => ({ ...comun, type: 'multiple_response', options: ['a', 'b', 'c'], correctAnswers: c }) as unknown as Question
    const r = recorregirFila(filaMoodle(q([0, 1]), { type: 'multiple_response', value: [2, 0] }, false), q([0, 2]))
    expect(r).toMatchObject({ isCorrect: true, payload: { correctAnswers: [0, 2] } })
  })
  it('ordenar: lo que ordenó cada uno se lleva al orden nuevo por su texto', () => {
    const q = (items: string[]) => ({ ...comun, type: 'ordering', items }) as unknown as Question
    const r = recorregirFila(filaMoodle(q(['a', 'b', 'c']), { type: 'ordering', value: [1, 0, 2] }, false), q(['b', 'a', 'c']))
    expect(r).toMatchObject({ isCorrect: true, payload: { items: ['b', 'a', 'c'], selectedOrder: [0, 1, 2], selectedText: '1. b · 2. a · 3. c' } })
  })
  it('unir: vale si las respuestas ofrecidas son las mismas', () => {
    const q = (d: string[]) => ({ ...comun, type: 'matching', pairs: ['x', 'y', 'z'].map((left, i) => ({ left, right: d[i] })) }) as unknown as Question
    const vieja = filaMoodle(q(['1', '2', '3']), { type: 'matching', value: ['2', '1', '3'] }, false)
    expect(recorregirFila(vieja, q(['2', '1', '3']))).toMatchObject({ isCorrect: true })
    expect(recorregirFila(vieja, q(['2', '9', '3']))).toBe(OTRA_VERSION)
  })
  it('completar: con las mismas palabras en otro lugar', () => {
    const q = (choices: string[]) => ({ ...comun, type: 'gapselect', text: '[[1]] y [[2]] y [[3]]', choices }) as unknown as Question
    const r = recorregirFila(filaMoodle(q(['a', 'b', 'c', 'd']), { type: 'gapselect', value: [1, 0, 2] }, false), q(['b', 'a', 'c', 'd']))
    expect(r).toMatchObject({ isCorrect: true, payload: { selectedChoices: [0, 1, 2] } })
  })

  describe('cortas', () => {
    const corta = (acceptedAnswers: string[]) => ({ ...comun, question: '¿Capital de Francia?', type: 'short_answer', acceptedAnswers }) as unknown as Question
    const f = (payload: Record<string, unknown>, is_correct: boolean | null) =>
      fila({ question_text: '¿Capital de Francia?', question_type: 'short_answer', answer_payload: { acceptedAnswers: ['Lyon'], ...payload }, is_correct })

    it('la que ahora coincide con una aceptada pasa a bien, aunque la IA la hubiera dado por mala', () => {
      const r = recorregirFila(f({ selectedText: 'París', correccionIa: { isCorrect: false, feedback: null }, puntaje: 0.5 }, false), corta(['París']))
      expect(r).toMatchObject({ isCorrect: true, payload: { acceptedAnswers: ['París'] } })
      expect(r?.payload).not.toHaveProperty('correccionIa')
      expect(r?.payload).not.toHaveProperty('puntaje')
    })
    it('lo que valoró la docente no se mueve', () => {
      const marca = { valoracion: 'mal', nota: null, el: '2026-12-28T00:00:00Z' }
      expect(recorregirFila(f({ selectedText: 'París', corregidaPorDocente: marca }, false), corta(['París']))).toMatchObject({ isCorrect: false, payload: { corregidaPorDocente: marca } })
    })
    it('la que estaba bien solo por una aceptada que se sacó vuelve a esperar a la docente, sin IA', () => {
      expect(recorregirFila(f({ selectedText: 'Lyon' }, true), corta(['París']))).toMatchObject({ isCorrect: null, payload: { gradingStatus: 'ungraded' } })
      // EQE3 · De parcial a entera también movió su nota: lleva la marca.
      expect(recorregirFila(f({ selectedText: 'París', correccionIa: { isCorrect: true, feedback: null, parcial: true }, puntaje: 0.5 }, true), corta(['París']))).toMatchObject({ isCorrect: true, payload: { claveCorregida: true } })
    })
    it('agregar una aceptada no toca la que la IA había dado por buena, aunque no haya quedado su marca', () => {
      expect(recorregirFila(f({ selectedText: 'la ciudad luz' }, true), corta(['Lyon', 'París']))).toMatchObject({ isCorrect: true })
    })
    it('ni la baja cuando la lista nueva ya no la dejaría pasar', () => {
      const ia = { isCorrect: true, feedback: null }
      expect(recorregirFila(f({ selectedText: '¿Capital de Francia?', correccionIa: ia }, true), corta(['París']))).toMatchObject({ isCorrect: true, payload: { correccionIa: ia } })
    })
    it('la que corrigió la IA y sigue sin coincidir queda como estaba', () => {
      expect(recorregirFila(f({ selectedText: 'no sé', correccionIa: { isCorrect: false, feedback: null } }, false), corta(['París']))).toMatchObject({ isCorrect: false })
    })
  })
})
