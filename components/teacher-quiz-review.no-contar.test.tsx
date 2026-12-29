// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))

import { TeacherQuizReview } from './teacher-quiz-review'
import type { TeacherQuiz } from '@/lib/types'

const q = (id: string) => ({ id, type: 'multiple_choice', question: `Consigna ${id}`, options: ['a', 'b'], correctAnswer: 0, explanation: '', topic: 't', topicName: 'T' })
const quiz = { id: 5, title: 'Tarea', subjectName: 'Matemática', teacherProgramId: 1, mode: 'mixto', status: 'saved', questionCount: 2, questions: [q('q1'), q('q2')], selectedTopics: [] } as unknown as TeacherQuiz

let rendida = true
const pedidos: unknown[] = []
beforeEach(() => {
  rendida = true
  pedidos.length = 0
  localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string, opciones?: RequestInit) => {
    if (!String(url).endsWith('/no-contar')) return Response.json({})
    if (opciones?.method !== 'POST') return Response.json({ rendida })
    pedidos.push(JSON.parse(String(opciones.body)))
    const { noContar } = JSON.parse(String(opciones.body))
    return Response.json({ questions: [q('q1'), { ...q('q2'), ...(noContar ? { noCuenta: true } : {}) }], recalculo: { notas: 2, subieron: 2, bajaron: 0, porCorregir: 0, quedaron: 0 } })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = (onSaved = vi.fn()) => render(<TeacherQuizReview quiz={quiz} onClose={vi.fn()} onSaved={onSaved} />)

describe('«No contar esta pregunta» en la revisión', () => {
  it('en una tarea rendida marca la pregunta, dice cuántas notas cambiaron y se puede deshacer', async () => {
    const onSaved = vi.fn()
    montar(onSaved)
    fireEvent.click(await screen.findByRole('button', { name: 'No contar esta pregunta (pregunta 2)' }))
    const volver = await screen.findByRole('button', { name: 'Volver a contarla (pregunta 2)' })
    expect(screen.getByText('No cuenta en la nota')).toBeTruthy()
    expect(document.querySelector('[data-notas-recalculadas]')?.textContent).toBe('Esta pregunta ya no cuenta. 2 notas cambiaron: 2 subieron.')
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 5 }), { copiado: false, reasignadas: 0 })
    fireEvent.click(volver)
    await screen.findByRole('button', { name: 'No contar esta pregunta (pregunta 2)' })
    expect(pedidos).toEqual([{ preguntaId: 'q2', noContar: true }, { preguntaId: 'q2', noContar: false }])
  })

  it('en una que nadie rindió no aparece', async () => {
    rendida = false
    montar()
    await waitFor(() => expect(vi.mocked(fetch).mock.calls.map((c) => String(c[0]))).toContain('/api/teacher/quizzes/5/no-contar'))
    await Promise.resolve()
    expect(screen.queryByRole('button', { name: /No contar esta pregunta/ })).toBeNull()
  })
})
