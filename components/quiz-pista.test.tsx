// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QuizPista } from './quiz-pista'
import { base } from '@/lib/pregunta-alumno.ejemplos'
import type { Question } from '@/lib/types'

const pregunta = { ...base, id: 'q1', type: 'multiple_choice', question: 'Elegí', options: ['A', 'B'], correctAnswer: 0 } as Question
const tarea = { assignmentId: 7, tipo: 'tarea' as const, pistasEnTareas: true }

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('QuizPista en una tarea (AS3)', () => {
  it('muestra el botón y el aviso, y después de pedirla queda la pista sin botón', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ pista: 'Releé el enunciado.' })))
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    expect(screen.getByText('Podés pedir una pista por pregunta. No te baja la nota.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText(/Releé el enunciado/)).toBeTruthy())
    expect(screen.queryByRole('button', { name: /Pedir una pista/ })).toBeNull()
  })

  it('si el servidor dice que ya la pidió (409), avisa y no deja pedir otra', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'x' }, { status: 409 })))
    render(<QuizPista question={pregunta} contexto={tarea} respondida={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Pedir una pista/ }))
    await waitFor(() => expect(screen.getByText('Ya pediste la pista de esta pregunta.')).toBeTruthy())
    expect(screen.queryByRole('button', { name: /Pedir una pista/ })).toBeNull()
  })

  it('no aparece en un diagnóstico, sin la 063, ni después de responder', () => {
    const { container, rerender } = render(<QuizPista question={pregunta} contexto={{ ...tarea, tipo: 'diagnostico' }} respondida={false} />)
    expect(container.textContent).toBe('')
    rerender(<QuizPista question={pregunta} contexto={{ ...tarea, pistasEnTareas: false }} respondida={false} />)
    expect(container.textContent).toBe('')
    rerender(<QuizPista question={pregunta} contexto={tarea} respondida={true} />)
    expect(container.textContent).toBe('')
  })
})
