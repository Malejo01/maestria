// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { AvisoDeClave } from './aviso-de-clave'
import { AVISOS_DE_CLAVE } from '@/lib/textos'

afterEach(cleanup)

const mc = (options: string[]) => ({
  id: 'q', topic: 't', topicName: 'T', type: 'multiple_choice', question: 'Consigna', options, correctAnswer: 0, explanation: 'x',
})

describe('AvisoDeClave', () => {
  it('con la clave de 48 caracteres y distractores de 12 avisa, con role note, ícono oculto y Editar de 44 px', () => {
    const onEditar = vi.fn()
    render(<AvisoDeClave pregunta={mc(['a'.repeat(48), 'b'.repeat(12), 'c'.repeat(12), 'd'.repeat(12)])} numero={2} onEditar={onEditar} />)
    const aviso = screen.getByRole('note')
    expect(within(aviso).getByText(AVISOS_DE_CLAVE.reglas.sesgo_de_longitud)).toBeTruthy()
    for (const svg of aviso.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true')
    const editar = within(aviso).getByRole('button', { name: /Editar las opciones: pregunta 2/ })
    expect(editar.className).toContain('min-h-11')
    fireEvent.click(editar)
    expect(onEditar).toHaveBeenCalledTimes(1)
  })

  it('con 47 contra 40 no dibuja nada', () => {
    const { container } = render(<AvisoDeClave pregunta={mc(['a'.repeat(47), 'b'.repeat(40), 'c'.repeat(40), 'd'.repeat(40)])} numero={1} onEditar={() => {}} />)
    expect(container.innerHTML).toBe('')
  })

  it.each([
    ['corta', { type: 'short_answer', question: 'q', acceptedAnswers: ['12', '13'], explanation: '' }],
    ['numérica', { type: 'numeric', question: 'q', correctAnswer: 7, explanation: 'La respuesta correcta es 8.' }],
    ['V/F', { type: 'true_false', question: 'q', correctAnswer: 'si', explanation: '' }],
  ])('sin opciones (%s): título y «Editar» hablan de la respuesta correcta', (_tipo, pregunta) => {
    render(<AvisoDeClave pregunta={pregunta} numero={3} onEditar={() => {}} />)
    const aviso = screen.getByRole('note')
    expect(aviso.getAttribute('aria-label')?.startsWith(AVISOS_DE_CLAVE.tituloSinOpciones)).toBe(true)
    expect(within(aviso).getByText(AVISOS_DE_CLAVE.tituloSinOpciones)).toBeTruthy()
    expect(within(aviso).queryByText(AVISOS_DE_CLAVE.titulo)).toBeNull()
    expect(within(aviso).getByRole('button', { name: /^Editar la respuesta correcta: pregunta 3/ })).toBeTruthy()
  })

  it('en opción múltiple el título no cambia', () => {
    render(<AvisoDeClave pregunta={mc(['a', 'a', 'b', 'c'])} numero={1} />)
    expect(within(screen.getByRole('note')).getByText(AVISOS_DE_CLAVE.titulo)).toBeTruthy()
  })
})
