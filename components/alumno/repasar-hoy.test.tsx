// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { REPASO as T } from '@/lib/textos'

vi.mock('@/lib/pedir-json', () => ({
  pedirJson: vi.fn(async () => ({ data: { preguntas: [{ id: 'q1', topic: 't', topicName: 'Tema', type: 'multiple_choice', question: '?', options: ['a', 'b'], correctAnswer: 0, explanation: '' }] } })),
}))

import { pedirJson } from '@/lib/pedir-json'
import { RepasarHoy } from './repasar-hoy'

afterEach(cleanup)

describe('RepasarHoy · nivel del título (BJ9)', () => {
  it('por defecto el título es un h2', async () => {
    render(<RepasarHoy />)
    await waitFor(() => expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy())
    expect(screen.getByRole('heading', { name: T.titulo }).tagName).toBe('H2')
  })

  it('con nivelTitulo 3 (dentro de «Para hoy») es un h3', async () => {
    render(<RepasarHoy nivelTitulo={3} />)
    await waitFor(() => expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy())
    expect(screen.getByRole('heading', { name: T.titulo }).tagName).toBe('H3')
  })
})

describe('RepasarHoy · CI5 · con y sin `inicial`', () => {
  const pregunta = { id: 'q9', topic: 't', topicName: 'Tema', type: 'multiple_choice', question: '?', options: ['a', 'b'], correctAnswer: 0, explanation: '' } as never

  it('sin `inicial` pide lo que toca al montar', async () => {
    vi.mocked(pedirJson).mockClear()
    render(<RepasarHoy materia="Álgebra" />)
    await waitFor(() => expect(screen.getByRole('heading', { name: T.titulo })).toBeTruthy())
    expect(pedirJson).toHaveBeenCalledTimes(1)
    expect(String(vi.mocked(pedirJson).mock.calls[0][0])).toContain('materia=%C3%81lgebra')
  })

  it('con `inicial` la tarjeta está en el primer render y no pide nada al montar', () => {
    vi.mocked(pedirJson).mockClear()
    const { container } = render(<RepasarHoy materia="Álgebra" inicial={[pregunta]} />)
    expect(container.querySelector('[data-repasar-hoy="1"]')).toBeTruthy()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con `inicial` vacío no dibuja nada y tampoco pide', () => {
    vi.mocked(pedirJson).mockClear()
    const { container } = render(<RepasarHoy inicial={[]} />)
    expect(container.querySelector('[data-repasar-hoy]')).toBeNull()
    expect(pedirJson).not.toHaveBeenCalled()
  })

  it('con `inicial` avisa a la pantalla que ya sabe si hay repaso', () => {
    const alResolver = vi.fn()
    render(<RepasarHoy inicial={[pregunta]} alResolver={alResolver} />)
    expect(alResolver).toHaveBeenCalled()
  })

  it('después de una acción (cambia `version`) o de otra materia vuelve a pedir, aunque haya `inicial`', async () => {
    vi.mocked(pedirJson).mockClear()
    const { rerender } = render(<RepasarHoy materia="Álgebra" inicial={[pregunta]} version={1} />)
    expect(pedirJson).not.toHaveBeenCalled()
    rerender(<RepasarHoy materia="Álgebra" inicial={[pregunta]} version={2} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(1))
    rerender(<RepasarHoy materia="Geometría" inicial={[pregunta]} version={2} />)
    await waitFor(() => expect(pedirJson).toHaveBeenCalledTimes(2))
  })
})
