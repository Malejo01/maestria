// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { AttemptAnswer } from '@/lib/types'
import { DetalleDelIntento } from './detalle-del-intento'

afterEach(cleanup)

const corta = (extra: Partial<AttemptAnswer> = {}): AttemptAnswer => ({
  id: '1',
  question_id: 'q1',
  question_text: '¿Qué es la fotosíntesis?',
  question_type: 'short_answer',
  answer_payload: { selectedText: 'comida con luz', acceptedAnswers: ['x'] },
  is_correct: false,
  explanation: '',
  topic_name: 'Plantas',
  ...extra,
})
const dibujar = (r: AttemptAnswer) => render(<DetalleDelIntento respuestas={[r]} cargando={false} explicaciones={{}} explicando={null} alExplicar={vi.fn()} />)

describe('BO3b · el alumno ve que su profe revisó la respuesta', () => {
  it('«Revisada por tu profe» con la valoración y la nota', () => {
    dibujar(corta({ is_correct: true, answer_payload: { selectedText: 'comida con luz', corregidaPorDocente: { valoracion: 'parcial', nota: 'Casi: faltó nombrar la luz.', el: 'x' } } }))
    expect(screen.getByText('Revisada por tu profe: Parcial')).toBeTruthy()
    expect(screen.getByText('Casi: faltó nombrar la luz.')).toBeTruthy()
  })

  it('sin nota, solo la marca; con «Mal», sigue mostrando la respuesta', () => {
    dibujar(corta({ answer_payload: { selectedText: 'comida con luz', corregidaPorDocente: { valoracion: 'mal', nota: null, el: 'x' } } }))
    expect(screen.getByText('Revisada por tu profe: Mal')).toBeTruthy()
    expect(document.querySelectorAll('[data-revisada-por-tu-profe] p')).toHaveLength(1)
  })

  it('una respuesta que nadie revisó no lleva la marca', () => {
    dibujar(corta())
    expect(screen.queryByText(/Revisada por tu profe/)).toBeNull()
  })
})

/** LS352 · «Bien» y «Mal» son el nombre de un ícono (`role="img"`): un `aria-label` en un `<svg>` suelto no siempre se lee. */
describe('LS352 · cada respuesta dice si estuvo bien o mal', () => {
  it('una correcta es una imagen llamada «Bien»; una incorrecta, «Mal»', () => {
    render(<DetalleDelIntento respuestas={[corta({ id: '1', is_correct: true }), corta({ id: '2', is_correct: false })]} cargando={false} explicaciones={{}} explicando={null} alExplicar={vi.fn()} />)
    expect(screen.getByRole('img', { name: 'Bien' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Mal' })).toBeTruthy()
  })
})
