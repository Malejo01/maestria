// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TeacherQuizReview, VistaDePregunta } from './teacher-quiz-review'
import type { MultipleChoiceQuestion, TeacherQuiz } from '@/lib/types'
import { AVISOS_DE_CLAVE } from '@/lib/textos'

const pregunta = (id: string, over: Partial<MultipleChoiceQuestion> = {}): MultipleChoiceQuestion => ({
  id,
  topic: 't1',
  topicName: 'Tema',
  type: 'multiple_choice',
  question: `Consigna ${id}`,
  options: ['uno', 'dos', 'tres', 'cuatro'],
  correctAnswer: 0,
  explanation: 'Porque sí.',
  ...over,
})

const LARGA = 'a'.repeat(48)
const quiz = (): TeacherQuiz => ({
  id: 7,
  userId: 'u1',
  teacherProgramId: 1,
  title: 'Unidad',
  subjectName: 'Matemática',
  mode: 'mixto',
  status: 'saved',
  selectedTopics: [{ id: 't1', name: 'Tema' }],
  questionCount: 3,
  questions: [pregunta('a'), pregunta('b', { options: [LARGA, 'b'.repeat(12), 'c'.repeat(12), 'd'.repeat(12)] }), pregunta('c')],
  createdAt: '2026-12-20T00:00:00.000Z',
  updatedAt: '2026-12-20T00:00:00.000Z',
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('CL4 · avisos de clave en «Revisá y aprobá»', () => {
  it('aparece en la pregunta que cumple la regla y no en las otras', () => {
    render(<TeacherQuizReview quiz={quiz()} onClose={() => {}} onSaved={() => {}} />)
    const avisos = screen.getAllByRole('note').filter((n) => n.hasAttribute('data-aviso-de-clave'))
    expect(avisos).toHaveLength(1)
    expect(within(avisos[0]).getByText(AVISOS_DE_CLAVE.reglas.sesgo_de_longitud)).toBeTruthy()
    // La segunda tarjeta es la que lo trae.
    const item = avisos[0].closest('li')!
    expect(within(item).getByText('Consigna b')).toBeTruthy()
  })

  it('role="note", ícono aria-hidden y «Editar» con nombre accesible y 44 px', () => {
    render(<TeacherQuizReview quiz={quiz()} onClose={() => {}} onSaved={() => {}} />)
    const aviso = document.querySelector('[data-aviso-de-clave]') as HTMLElement
    expect(aviso.getAttribute('role')).toBe('note')
    for (const svg of aviso.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true')
    const editar = within(aviso).getByRole('button', { name: /Editar las opciones: pregunta 2/ })
    expect(editar.className).toContain('min-h-11')
  })

  it('al editar las opciones para que dejen de cumplirla, desaparece sin recargar', async () => {
    const user = userEvent.setup()
    render(<TeacherQuizReview quiz={quiz()} onClose={() => {}} onSaved={() => {}} />)
    const aviso = document.querySelector('[data-aviso-de-clave]') as HTMLElement
    await user.click(within(aviso).getByRole('button', { name: /Editar las opciones: pregunta 2/ }))
    const item = screen.getByDisplayValue(LARGA).closest('li')!
    // CL6a: el aviso sigue a la vista sin «Editar», con el foco dentro del editor.
    expect(within(item).getByRole('note')).toBeTruthy()
    expect(within(within(item).getByRole('note')).queryByRole('button')).toBeNull()
    expect(item.querySelector('[data-editor-de]')!.contains(document.activeElement)).toBe(true)
    fireEvent.change(screen.getByDisplayValue(LARGA), { target: { value: 'a'.repeat(14) } })
    await user.click(within(item).getByRole('button', { name: /Terminar|Listo/ }))
    expect(document.querySelector('[data-aviso-de-clave]')).toBeNull()
  })

  it('no bloquea «Aprobar» ni «Aprobar todas»', () => {
    render(<TeacherQuizReview quiz={quiz()} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={() => {}} />)
    for (const b of screen.getAllByRole('button', { name: /Aprobar/ })) {
      expect((b as HTMLButtonElement).disabled).toBe(false)
    }
    expect(screen.getByRole('button', { name: /Aprobar y mandar/ })).toHaveProperty('disabled', false)
  })

  it('la vista previa del alumno (VistaDePregunta) no lo muestra', () => {
    render(<VistaDePregunta question={quiz().questions[1] as MultipleChoiceQuestion} />)
    expect(screen.queryByText(AVISOS_DE_CLAVE.reglas.sesgo_de_longitud)).toBeNull()
    expect(screen.queryByRole('note')).toBeNull()
  })
})
