// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { respuestaSinClave } from '@/lib/intento-sin-clave'
import type { AttemptAnswer, QuizAttempt } from '@/lib/types'
import { DetalleDelIntento } from './detalle-del-intento'
import { IntentoDelInvitado } from './intento-del-invitado'
import { formatAttemptAnswerText } from './texto-de-respuesta'
import { MI_PROGRESO } from '@/lib/textos'

/** EQB33.1b · AL0: sin la clave (quedan intentos) no se dibuja «Correcta:» ni se ofrece explicar el error. */
afterEach(cleanup)

const errada = (tipo: string, extra: Record<string, unknown>) =>
  ({ id: '1', question_id: 'q1', question_text: 'Consigna', question_type: tipo, is_correct: false, explanation: '', topic_name: 'T', ...extra }) as unknown as AttemptAnswer

const CASOS: [string, AttemptAnswer, string][] = [
  ['opción múltiple', errada('multiple_choice', { options: ['uno', 'dos'], selected_answer: 0, correct_answer: 1, answer_payload: null }), 'B) dos'],
  ['verdadero o falso', errada('true_false', { answer_payload: { selectedAnswer: false, correctAnswer: true } }), 'Verdadero'],
  ['numérica', errada('numeric', { answer_payload: { selectedValue: 3, correctAnswer: 4 } }), '4'],
  ['corta', errada('short_answer', { answer_payload: { selectedText: 'luna', acceptedAnswers: ['sol'] } }), 'sol'],
  ['emparejamiento', errada('matching', { answer_payload: { selectedText: 'a-2', acceptedAnswers: ['a-1'] } }), 'a-1'],
]

const intento = { id: 7, subject: 'Mate', mode: 'practico', assignment_id: 3, score: '5', correct_answers: 1, total_questions: 2, completed_at: '2026-12-20T10:00:00Z' } as unknown as QuizAttempt

const QUIENES: [string, (r: AttemptAnswer) => void][] = [
  ['alumno con cuenta', (r) => render(<DetalleDelIntento respuestas={[r]} cargando={false} explicaciones={{}} explicando={null} alExplicar={vi.fn()} />)],
  ['invitado', (r) => render(<IntentoDelInvitado attempt={intento} answers={[r]} />)],
]

describe.each(QUIENES)('%s', (_quien, dibujar) => {
  it.each(CASOS)('%s con clave: muestra la correcta', (_tipo, respuesta, correcta) => {
    dibujar(respuesta)
    expect(screen.getByText(/^Correcta:/).textContent).toContain(correcta)
    expect(screen.queryByText(MI_PROGRESO.correctaMasTarde)).toBeNull()
    // La corta nunca ofrece explicación.
    expect(screen.queryByRole('button', { name: /Explic/i }) !== null).toBe(respuesta.question_type !== 'short_answer')
  })

  it.each(CASOS)('%s sin clave: ni «Correcta:» ni explicar', (_tipo, respuesta) => {
    const sinClave = respuestaSinClave(respuesta)
    expect(formatAttemptAnswerText(sinClave, 'correct')).toBe('')
    dibujar(sinClave)
    expect(screen.getByText(/^Tu respuesta/)).toBeTruthy()
    expect(screen.queryByText(/Correcta:/)).toBeNull()
    expect(screen.getByText(MI_PROGRESO.correctaMasTarde)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Explic/i })).toBeNull()
  })
})
