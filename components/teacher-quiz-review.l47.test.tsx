// @vitest-environment jsdom
/** L47 · C587 en «Revisá y aprobá» de una tarea guardada. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { SessionProvider } from 'next-auth/react'
import { TeacherQuizReview } from './teacher-quiz-review'
import type { Question, TeacherQuiz } from '@/lib/types'

const pregunta = { id: 'q1', topic: 't1', topicName: 'Funciones', type: 'multiple_choice', question: 'El grado es:', options: ['cuatro', 'tres'], correctAnswer: 0, explanation: 'x' } as Question
const quiz = {
  id: 42, userId: 'u1', teacherProgramId: 14, title: 'Unidad 5', subjectName: 'Matemática', mode: 'mixto', status: 'saved',
  selectedTopics: [{ id: 't1', name: 'Funciones' }], questionCount: 1, questions: [pregunta], createdAt: '2026-08-24T00:00:00.000Z', updatedAt: '2026-08-24T00:00:00.000Z',
} as unknown as TeacherQuiz
const pedidos = vi.fn()

beforeEach(() => {
  window.localStorage.clear()
  pedidos.mockReset()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') pedidos(url)
    return new Response('{}')
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const abrir = () => {
  render(
    <SessionProvider session={{ user: { id: 'd', role: 'DOCENTE' }, expires: '2099-01-01' } as never}>
      <TeacherQuizReview quiz={quiz} onClose={vi.fn()} onSaved={vi.fn()} />
    </SessionProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: /Editar la pregunta 1/i }))
}
const vaciar = (valor: string) => {
  const campo = screen.getByDisplayValue(valor)
  fireEvent.change(campo, { target: { value: ' ' } })
  return campo
}

describe('C587 en la tarea guardada', () => {
  it('«Listo» no cierra el editor: error y foco en el campo', () => {
    abrir()
    const campo = vaciar('El grado es:')
    fireEvent.click(screen.getByRole('button', { name: /Editar la pregunta 1/i }))
    expect(screen.getByRole('alert').textContent).toBe('Completá el enunciado.')
    expect(document.activeElement).toBe(campo)
  })

  it('«Guardar» no manda nada', () => {
    abrir()
    const campo = vaciar('cuatro')
    fireEvent.click(screen.getAllByRole('button', { name: /^Guardar/ })[0])
    expect(screen.getByRole('alert').textContent).toBe('Completá la opción A.')
    expect(document.activeElement).toBe(campo)
    expect(pedidos).not.toHaveBeenCalled()
  })
})
