// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

vi.mock('@/components/latex-renderer', () => ({ LaTeXRenderer: ({ content }: { content: string }) => <span data-dibujado="">{content}</span> }))

import { AnswerRecap, answerRecapParts, answerRecapLine } from './answer-recap'
import { partesDeRespuestaGuardada } from './alumno/progreso/texto-de-respuesta'
import { payloadDeRespuesta, respuestaEnTexto } from '@/lib/tipos-moodle'
import type { Answer, AttemptAnswer } from '@/lib/types'

/** EQD7.1 (QA) · Cada respuesta se dibuja sola: el «$» de un precio no se aparea con el de la fórmula siguiente. */
afterEach(cleanup)
const formula = '$\\frac{3}{4}$'
const respuesta = { type: 'gapselect', text: 'El jugo cuesta [[1]] y lleva [[2]]', choices: ['$500', formula], selectedChoices: [0, 1], questionId: 'q' } as unknown as Answer

describe('las respuestas juntas', () => {
  it('cada palabra va sola, y el texto junto no cambia', () => {
    expect(answerRecapParts(respuesta, 'selected')).toContain('$500')
    expect(answerRecapParts(respuesta, 'selected')).toContain(formula)
    expect(answerRecapLine(respuesta, 'selected')).toBe('El jugo cuesta [$500] y lleva [$\\frac{3}{4}$]')
    expect(respuestaEnTexto(respuesta, 'selected')).toBe(answerRecapLine(respuesta, 'selected'))
    render(<AnswerRecap answer={respuesta} />)
    for (const d of document.querySelectorAll('[data-dibujado]')) expect([formula, '$500']).toContain(d.textContent)
    expect(document.body.textContent).toContain('[$500] y lleva')
  })
  it('lo guardado se parte igual; si no coincide con el texto, queda entero', () => {
    const payload = payloadDeRespuesta(respuesta)!
    const fila = { question_type: 'gapselect', answer_payload: payload } as unknown as AttemptAnswer
    expect(partesDeRespuestaGuardada(fila, 'selected')).toContain(formula)
    const otra = { question_type: 'gapselect', answer_payload: { ...payload, selectedText: 'otra cosa' } } as unknown as AttemptAnswer
    expect(partesDeRespuestaGuardada(otra, 'selected')).toEqual(['otra cosa'])
  })
})

describe('un hueco adentro de una fórmula', () => {
  const armar = (text: string, choices: string[]) => ({ type: 'gapselect', text, choices, selectedChoices: choices.map((_, i) => i), questionId: 'q' }) as unknown as Answer
  it('va entero, y el texto junto no cambia', () => {
    const a = armar('Da $2+3=[[1]]$ y sobra [[2]].', ['5', '1'])
    expect(answerRecapParts(a, 'selected')).toContain('$2+3=[5]$')
    expect(answerRecapLine(a, 'selected')).toBe('Da $2+3=[5]$ y sobra [1].')
  })
  it('entre dos precios no es una fórmula', () => {
    const a = armar('Paga $[[1]] y $[[2]] de vuelto', ['500', '20'])
    expect(answerRecapParts(a, 'selected')).toContain('500')
    expect(answerRecapParts(a, 'selected').join('')).toBe('Paga $[500] y $[20] de vuelto')
  })
})
