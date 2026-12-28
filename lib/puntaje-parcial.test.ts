import { describe, expect, it } from 'vitest'
import { PUNTAJE_PARCIAL, PUNTAJES_PARCIALES, esPuntajeParcial, puntajeDe, scoreOutOfTen, tallyAnswers } from './answer-grading'
import { payloadRevisado, leerCorreccionIa, valoracionDeLaIa, valoracionInicial, confirmablesDelGrupo } from './cortas-revisadas'
import { pendientesQueCambian } from './nota-parcial'
import { notaDeMejoresIntentos } from './dos-poblaciones'
import { firmarVeredicto, leerVeredicto, leerVeredictoCompleto } from './veredicto-corta'
import { recalcularIntento } from './corregir-servidor'
import type { Answer, Question } from './types'

const r = (isCorrect: boolean, puntaje?: number, gradingStatus?: 'ungraded') => ({ isCorrect, puntaje, gradingStatus }) as unknown as Answer

describe('G2 · puntaje de una respuesta', () => {
  it('sin puntaje vale lo de siempre; con puntaje, acotado de 0 a 1', () => {
    expect(puntajeDe(r(true))).toBe(1)
    expect(puntajeDe(r(false))).toBe(0)
    expect(puntajeDe(r(true, 0.75))).toBe(0.75)
    expect(puntajeDe(r(true, 7))).toBe(1)
    expect(puntajeDe(r(true, -1))).toBe(0)
    expect(puntajeDe({ isCorrect: true, puntaje: 'basura' })).toBe(1)
    expect(puntajeDe({ isCorrect: true, puntaje: Number.NaN })).toBe(1)
    expect(PUNTAJE_PARCIAL).toBe(0.5)
    expect(PUNTAJES_PARCIALES).toEqual([0.25, 0.5, 0.75])
    expect(esPuntajeParcial(0.25)).toBe(true)
    expect(esPuntajeParcial(1)).toBe(false)
  })

  it('un ensayo de 7,5 y 3 bien de 4 en total dan 9,38', () => {
    expect(scoreOutOfTen(tallyAnswers([r(true, 0.75), r(true), r(true), r(true)]))).toBe(9.38)
  })

  it.each([
    [0.25, 6.25],
    [0.5, 7.5],
    [0.75, 8.75],
  ])('una parcial de %s y una bien: %s', (p, nota) => {
    expect(scoreOutOfTen(tallyAnswers([r(true, p), r(true)]))).toBe(nota)
  })

  it('lo sin calificar sale del denominador y los conteos siguen enteros', () => {
    const t = tallyAnswers([r(true, 0.5), r(false), r(false, undefined, 'ungraded')])
    expect(t).toMatchObject({ correct: 1, incorrect: 1, ungraded: 1, graded: 2, puntos: 0.5 })
    expect(scoreOutOfTen(t)).toBe(2.5)
  })
})

describe('G2 · la revisión de la docente', () => {
  const ahora = new Date('2026-12-28T12:00:00Z')

  it('Parcial vale la mitad o lo elegido; Bien y Mal borran el puntaje', () => {
    expect(payloadRevisado({}, 'parcial', null, ahora).puntaje).toBe(0.5)
    expect(payloadRevisado({}, 'parcial', null, ahora, 0.75).puntaje).toBe(0.75)
    expect(payloadRevisado({}, 'parcial', null, ahora, 1).puntaje).toBe(0.5)
    expect('puntaje' in payloadRevisado({ puntaje: 0.5 }, 'bien', null, ahora)).toBe(false)
    expect('puntaje' in payloadRevisado({ puntaje: 0.5 }, 'mal', null, ahora)).toBe(false)
  })

  it('lo que la IA dio por parcial se propone y se confirma como parcial', () => {
    const ia = leerCorreccionIa({ correccionIa: { isCorrect: true, feedback: 'x', parcial: true } })!
    expect(ia.parcial).toBe(true)
    expect(valoracionDeLaIa(ia)).toBe('parcial')
    expect(valoracionInicial({ marca: null, correcta: true, ia })).toBe('parcial')
    const { items, conteo } = confirmablesDelGrupo([{ estado: 'ia' as const, correcta: false, ia }])
    expect(items[0].valoracion).toBe('parcial')
    expect(conteo).toEqual({ bien: 0, mal: 0, parcial: 1 })
  })
})

describe('G2 · el veredicto firmado', () => {
  const c = { userId: 'u1', assignmentId: 3, questionId: 'q1', texto: 'hola' }

  it('los tokens de antes siguen valiendo y el parcial viaja firmado', () => {
    const viejo = firmarVeredicto(c, true)
    expect(viejo.startsWith('1.')).toBe(true)
    expect(leerVeredicto(viejo, c)).toBe(true)
    expect(leerVeredictoCompleto(viejo, c)).toEqual({ correcta: true, parcial: false })
    const parcial = firmarVeredicto(c, true, true)
    expect(leerVeredictoCompleto(parcial, c)).toEqual({ correcta: true, parcial: true })
  })

  it('no se puede agregar ni sacar el parcial a mano', () => {
    const entero = firmarVeredicto(c, true)
    const parcial = firmarVeredicto(c, true, true)
    expect(leerVeredictoCompleto(entero.replace('1.', '1p.'), c)).toBeNull()
    expect(leerVeredictoCompleto(parcial.replace('1p.', '1.'), c)).toBeNull()
    expect(leerVeredictoCompleto(parcial, { ...c, texto: 'otra' })).toBeNull()
  })

  const corta = { id: 'q1', type: 'short_answer', question: '¿Qué es un átomo?', acceptedAnswers: ['la unidad de la materia'], explanation: '', topic: 't', topicName: 'T' } as unknown as Question
  const resp = { questionId: 'q1', seleccionServidor: { type: 'short_answer', value: 'algo chiquito' } }

  it('al guardar la tarea, la parcial suma la mitad y queda anotada para la docente', () => {
    const i = recalcularIntento([corta], [resp], () => ({ correcta: true, parcial: true }))
    expect(i.nota).toBe(5)
    expect(i.correctas).toBe(1)
    expect(i.answers[0]).toMatchObject({ puntaje: 0.5, correccionIa: { isCorrect: true, parcial: true } })
  })

  it('lo que diga el cliente sobre el puntaje no cuenta', () => {
    const i = recalcularIntento([corta], [{ ...resp, puntaje: 1, isCorrect: true }], () => false)
    expect(i.nota).toBe(0)
    expect('puntaje' in i.answers[0]).toBe(false)
  })

  it('con la selección fijada, el parcial sale del token guardado', () => {
    const fijada = { seleccion: resp.seleccionServidor, isCorrect: true, veredicto: '1p.guardado' }
    const i = recalcularIntento([corta], [{ ...resp, veredicto: 'del-cliente' }], (x) => (x.veredicto === 'nunca' ? { correcta: true, parcial: true } : null), new Map([['q1', fijada]]))
    expect(i.nota).toBe(5)
  })
})

describe('G2 · las cuentas que juntan intentos usan la nota guardada', () => {
  it('la mejor nota de cada tarea', () => {
    expect(notaDeMejoresIntentos([{ asignacionId: 1, correctas: 4, calificadas: 4, nota: 9.38 }])).toBe(9.4)
    expect(notaDeMejoresIntentos([{ asignacionId: 1, correctas: 4, calificadas: 4 }])).toBe(10)
  })

  it('lo pendiente puede cambiar la nota según los puntos, no los aciertos', () => {
    // 2 aciertos enteros ya no son un 10 si uno fue parcial: el otro intento todavía puede pasarlo.
    const intentos = [
      { correctas: 2, calificadas: 2, sinCalificar: 0, nota: 7.5 },
      { correctas: 1, calificadas: 1, sinCalificar: 1, nota: 10 },
    ]
    expect(pendientesQueCambian(intentos)).toBe(1)
    expect(pendientesQueCambian([{ ...intentos[0], nota: 10 }, intentos[1]])).toBe(0)
  })
})
