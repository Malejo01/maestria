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
})
