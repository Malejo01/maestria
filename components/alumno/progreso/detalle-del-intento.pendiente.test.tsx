// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { respuestaSinClave } from '@/lib/intento-sin-clave'
import { MI_PROGRESO } from '@/lib/textos'
import type { AttemptAnswer, QuizAttempt } from '@/lib/types'
import { DetalleDelIntento } from './detalle-del-intento'
import { IntentoDelHistorial } from './intento-del-historial'
import { IntentoDelInvitado } from './intento-del-invitado'

/** EQB34.2 · Una corta que todavía no corrigió nadie no es «Mal»: espera. */
afterEach(cleanup)

const pendiente = {
  id: '1',
  question_id: 'q1',
  question_text: 'Consigna',
  question_type: 'short_answer',
  answer_payload: { selectedText: 'luna', acceptedAnswers: ['sol'], gradingStatus: 'ungraded', gradingReason: 'ai_unavailable' },
  is_correct: null,
  explanation: '',
  topic_name: 'T',
} as unknown as AttemptAnswer

const tarea = { id: '7', subject: 'Mate', mode: 'practico', topics: [], assignment_id: 3, score: 6.7, correct_answers: 2, incorrect_answers: 1, total_questions: 5, completed_at: '2026-12-20T10:00:00Z' } as unknown as QuizAttempt
const practica = { ...tarea, assignment_id: null } as QuizAttempt

const QUIENES: [string, (r: AttemptAnswer, i: QuizAttempt) => void][] = [
  ['alumno con cuenta', (r, i) => render(<DetalleDelIntento respuestas={[r]} esPractica={i.assignment_id === null} cargando={false} explicaciones={{}} explicando={null} alExplicar={vi.fn()} />)],
  ['invitado', (r, i) => render(<IntentoDelInvitado attempt={i} answers={[r]} />)],
]

describe.each(QUIENES)('%s', (_quien, dibujar) => {
  it('EQE5.2: la que «no cuenta» lo dice y no se muestra ni bien ni mal', () => {
    dibujar({ ...pendiente, is_correct: false, answer_payload: { selectedText: 'luna', acceptedAnswers: ['sol'], noCuenta: true } } as AttemptAnswer, tarea)
    expect(screen.getByText(MI_PROGRESO.noCuenta)).toBeTruthy()
    expect(screen.queryByRole('img', { name: MI_PROGRESO.mal })).toBeNull()
  })

  it.each([
    ['con clave', pendiente],
    ['sin clave', respuestaSinClave(pendiente)],
  ])('%s: ni «Mal», ni «Correcta:», ni explicar', (_n, respuesta) => {
    dibujar(respuesta, tarea)
    expect(screen.queryByRole('img', { name: MI_PROGRESO.mal })).toBeNull()
    // EQB35.2 · Se lee una sola vez: la línea visible; el reloj es decorativo.
    expect(screen.getByText(MI_PROGRESO.esperaATuDocente)).toBeTruthy()
    expect(screen.queryByRole('img', { name: MI_PROGRESO.esperaATuDocente })).toBeNull()
    expect(document.querySelector(`[aria-label="${MI_PROGRESO.esperaATuDocente}"]`)).toBeNull()
    expect(screen.getByText(/^Tu respuesta/).textContent).toContain('luna')
    expect(screen.queryByText(/Correcta:/)).toBeNull()
    expect(screen.queryByRole('button', { name: /Explic/i })).toBeNull()
  })

  it('en una práctica no hay docente: «Quedó sin calificar»', () => {
    dibujar(pendiente, practica)
    expect(screen.getByText(MI_PROGRESO.quedoSinCalificar)).toBeTruthy()
    expect(screen.queryByText(MI_PROGRESO.esperaATuDocente)).toBeNull()
  })

  it('revisada por la docente: ya no está pendiente', () => {
    dibujar({ ...pendiente, is_correct: false, answer_payload: { selectedText: 'luna', corregidaPorDocente: { valoracion: 'mal', nota: null, el: 'x' } } }, tarea)
    expect(screen.getByRole('img', { name: MI_PROGRESO.mal })).toBeTruthy()
    expect(screen.queryByText(MI_PROGRESO.esperaATuDocente)).toBeNull()
  })
})

describe('la fila del intento cuenta los aciertos sobre las calificadas', () => {
  const fila = (i: QuizAttempt) => render(<ul><IntentoDelHistorial intento={i} Icono={() => null} fecha="hoy" abierto={false} alAlternar={() => {}}>{null}</IntentoDelHistorial></ul>)
  it('tarea con dos en espera', () => {
    fila(tarea)
    expect(screen.getByText('2/3 calificadas')).toBeTruthy()
  })
  it('EQB35.2 · sin pendientes, la fila queda como siempre', () => {
    fila({ ...tarea, incorrect_answers: 3, score: 4 })
    expect(screen.getByText('2/5')).toBeTruthy()
    expect(screen.queryByText(/calificadas/)).toBeNull()
  })
  it('EQE3 · si alguna sumó una parte, no dice «2/2» al lado de un 5', () => {
    fila({ ...tarea, correct_answers: 2, incorrect_answers: 0, total_questions: 2, score: 5 })
    expect(screen.getByText(MI_PROGRESO.conPuntosParciales)).toBeTruthy()
    expect(screen.queryByText(/2\/2/)).toBeNull()
  })
  it('práctica con dos en espera', () => {
    fila(practica)
    expect(screen.getByText('2 de 3 bien')).toBeTruthy()
  })
  it('sin el dato de las erradas, sobre el total', () => {
    fila({ ...tarea, incorrect_answers: undefined })
    expect(screen.getByText('2/5')).toBeTruthy()
  })
})

describe('EQE3 · lo que sumó una parte y la clave corregida', () => {
  it.each(QUIENES)('%s: una corta parcial dice «Parcial», no «Bien»', (_quien, mostrar) => {
    mostrar({ ...pendiente, is_correct: true, answer_payload: { selectedText: 'luna', puntaje: 0.25, corregidaPorDocente: { valoracion: 'parcial', nota: null } } } as AttemptAnswer, tarea)
    expect(screen.getByRole('img', { name: 'Parcial' })).toBeTruthy()
    expect(screen.queryByRole('img', { name: MI_PROGRESO.bien })).toBeNull()
  })
  it.each(QUIENES)('%s: lee por qué se movió su nota, aunque la correcta siga guardada', (_quien, mostrar) => {
    const fila = { ...pendiente, question_type: 'true_false', is_correct: false, answer_payload: { selectedAnswer: true, correctAnswer: false, claveCorregida: true } } as unknown as AttemptAnswer
    mostrar(respuestaSinClave(fila), tarea)
    expect(screen.getByText(MI_PROGRESO.claveCorregida)).toBeTruthy()
  })
})
