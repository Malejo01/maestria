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
