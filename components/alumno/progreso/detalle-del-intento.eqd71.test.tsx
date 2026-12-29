// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { AttemptAnswer } from '@/lib/types'
import { ENSAYO } from '@/lib/textos'
import { DetalleDelIntento } from './detalle-del-intento'

/** EQD7.1 · «10 de 10» al lado de «Corregida: 6» y «Parcial»: se dice cómo cuenta cada una. */
afterEach(cleanup)

const respuesta = (extra: Partial<AttemptAnswer>): AttemptAnswer => ({ id: '1', question_id: 'q1', question_text: '¿Por qué?', question_type: 'short_answer', answer_payload: { selectedText: 'x' }, is_correct: true, explanation: '', topic_name: 'T', ...extra })
const dibujar = (r: AttemptAnswer) => render(<DetalleDelIntento respuestas={[r]} cargando={false} explicaciones={{}} explicando={null} alExplicar={vi.fn()} />)
const ensayo = (nota: number) => respuesta({ question_type: 'essay', answer_payload: { tipo: 'essay', selectedText: 'x', estadoDeCorreccion: 'corregida', correccion: { nota, devolucion: '', criterios: [] } } })
const marca = (valoracion: string) => respuesta({ answer_payload: { selectedText: 'x', corregidaPorDocente: { valoracion, nota: null, el: 'x' } } })

describe('cómo cuenta en la nota', () => {
  it.each([
    [6, true],
    [5.5, false],
  ])('un ensayo de %s', (nota, bien) => {
    dibujar(ensayo(nota))
    expect(screen.getByText(ENSAYO.cuentaEnLaNota(bien ? 1 : 0))).toBeTruthy()
  })
  it('una corta «Parcial» cuenta como bien', () => {
    dibujar(marca('parcial'))
    expect(screen.getByText(ENSAYO.cuentaEnLaNota(1))).toBeTruthy()
  })
  it('«Bien» y «Mal» se explican solas', () => {
    dibujar(marca('mal'))
    expect(screen.queryByText(/En la nota de la tarea/)).toBeNull()
  })
  it('un ensayo sin corregir no lo dice', () => {
    dibujar(respuesta({ question_type: 'essay', answer_payload: { tipo: 'essay', selectedText: 'x' } }))
    expect(screen.queryByText(/En la nota de la tarea/)).toBeNull()
  })
})
