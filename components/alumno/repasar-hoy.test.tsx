// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { REPASO as T } from '@/lib/textos'

vi.mock('@/lib/pedir-json', () => ({
  pedirJson: vi.fn(async () => ({ data: { preguntas: [{ id: 'q1', topic: 't', topicName: 'Tema', type: 'multiple_choice', question: '?', options: ['a', 'b'], correctAnswer: 0, explanation: '' }] } })),
}))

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
