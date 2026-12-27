// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TeacherQuizReview } from './teacher-quiz-review'
import { olvidarLectura } from '@/lib/pedir-json'
import type { TeacherQuiz } from '@/lib/types'

/** EQC12.2 · El diálogo «Esta tarea ya fue rendida». Datos ficticios. */
const quiz = {
  id: 42,
  userId: 'u1',
  teacherProgramId: 14,
  title: 'Guía',
  subjectName: 'Matemática',
  mode: 'mixto',
  status: 'saved',
  selectedTopics: [],
  questionCount: 1,
  questions: [{ id: 'q1', topic: 't1', topicName: 'Funciones', type: 'multiple_choice', question: 'El grado de p(x) es:', options: ['4', '3'], correctAnswer: 0, explanation: 'x' }],
  createdAt: '2026-08-24T00:00:00.000Z',
  updatedAt: '2026-08-24T00:00:00.000Z',
} as unknown as TeacherQuiz

async function abrirElDialogo(modalidad: 'curso' | 'particular', alumnos: number, cambiarClave = false) {
  olvidarLectura('/api/teacher/plan')
  vi.stubGlobal('fetch', vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      return new Response(JSON.stringify({ requiresDecision: true, impact: { assignments: [], totalAttempts: 1, totalStudents: alumnos, requiresDecision: true } }), { status: 409 })
    }
    return new Response(JSON.stringify(String(url).includes('/api/teacher/plan') ? { plan: { modalidad }, renovar: null } : {}), { status: 200 })
  }))
  const user = userEvent.setup({ delay: null })
  render(<TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Editar la pregunta 1' }))
  await user.type(screen.getByDisplayValue('El grado de p(x) es:'), ' x')
  if (cambiarClave) await user.click(screen.getAllByRole('radio')[1])
  await user.click(screen.getByRole('button', { name: /^Guardar/ }))
  return screen.findByRole('dialog')
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQC12.2 · el diálogo de una tarea ya rendida', () => {
  it('con un alumno habla en singular', async () => {
    const dialogo = await abrirElDialogo('curso', 1)
    expect(dialogo.textContent).toContain('1 alumno ya la rindió, con 1 intento en total.')
  })

  it('con dos, en plural', async () => {
    const dialogo = await abrirElDialogo('curso', 2)
    expect(dialogo.textContent).toContain('2 alumnos ya la rindieron, con')
  })

  it('a la particular le habla de sus alumnos', async () => {
    const dialogo = await abrirElDialogo('particular', 2)
    await waitFor(() => expect(dialogo.textContent).toContain('hace que tus alumnos pasen a ver'))
    expect(dialogo.textContent).not.toContain('grupos')
  })

  it('a la docente de curso le habla de sus cursos', async () => {
    const dialogo = await abrirElDialogo('curso', 2)
    await waitFor(() => expect(dialogo.textContent).toContain('hace que los cursos pasen a usar'))
    expect(dialogo.textContent).not.toContain('grupos')
  })
})

describe('EQC13.1 · cambiar la respuesta correcta de una tarea ya rendida', () => {
  const AVISO = 'Cambiaste la respuesta correcta. Quien ya la rindió sigue viendo la anterior: avisale.'
  it('lo avisa en el diálogo', async () => {
    expect((await abrirElDialogo('curso', 1, true)).textContent).toContain(AVISO)
  })
  it('cambiando solo el enunciado, no', async () => {
    expect((await abrirElDialogo('curso', 1)).textContent).not.toContain(AVISO)
  })
})
