// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { render, screen, cleanup, act } from '@testing-library/react'
import { VEREDICTO } from '@/lib/textos'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { MultipleChoiceQuestion, QuizConfig } from '@/lib/types'

/** LS388 · El veredicto de «Verificar» se anuncia en una región viva, una sola vez, y el foco no se pierde. */
const config: QuizConfig = {
  subject: 'mat',
  subjectName: 'Matemática',
  topics: [{ id: 't1', name: 'Fracciones' }],
  mode: 'mixto',
  questionCount: 2,
  questionTypes: ['multiple_choice'],
}
const pregunta = (id: string, texto: string): MultipleChoiceQuestion => ({
  id,
  type: 'multiple_choice',
  topic: 't1',
  topicName: 'Fracciones',
  question: texto,
  explanation: 'Porque sí.',
  options: ['0', '1', '2', '3'],
  correctAnswer: 1,
})
const dos = [pregunta('a', '¿Cuánto es 1/2 + 1/2?'), pregunta('b', '¿Cuánto es 3 - 2?')]

const veredicto = () => document.querySelector('[data-veredicto]') as HTMLElement
const elegir = (opcion: string) =>
  act(() => {
    screen.getAllByRole('radio').filter((b) => b.textContent?.includes(opcion))[0].click()
  })
const verificar = () =>
  act(() => {
    screen.getByRole('button', { name: 'Verificar' }).click()
  })

afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.unstubAllGlobals()
})

describe('LS388 · el veredicto se anuncia', () => {
  it('la región viva ya estaba montada y vacía; al verificar una correcta dice «Correcto»', () => {
    act(() => useAppStore.getState().startQuiz(config, dos))
    render(<QuizEngine />)
    const region = veredicto()
    expect(region.getAttribute('role')).toBe('status')
    expect(region.textContent).toBe('')
    elegir('1')
    verificar()
    expect(veredicto()).toBe(region)
    expect(region.textContent).toBe(VEREDICTO.correcto)
  })

  it('una incorrecta dice «Respuesta incorrecta»', () => {
    act(() => useAppStore.getState().startQuiz(config, dos))
    render(<QuizEngine />)
    elegir('3')
    verificar()
    expect(veredicto().textContent).toBe(VEREDICTO.incorrecto)
  })

  it('un solo anuncio por verificación: hay una sola región con el veredicto y no se repite al re-renderizar', () => {
    act(() => useAppStore.getState().startQuiz(config, dos))
    const { rerender } = render(<QuizEngine />)
    elegir('1')
    verificar()
    rerender(<QuizEngine />)
    expect(document.querySelectorAll('[data-veredicto]')).toHaveLength(1)
    expect(document.querySelectorAll('[role="status"]:not(.sr-only)').length).toBe(0)
    expect(veredicto().textContent).toBe(VEREDICTO.correcto)
  })

  it('al pasar de pregunta la región arranca vacía (no arrastra el veredicto anterior)', () => {
    act(() => useAppStore.getState().startQuiz(config, dos))
    render(<QuizEngine />)
    elegir('1')
    verificar()
    act(() => screen.getByRole('button', { name: /Siguiente/ }).click())
    expect(screen.getByText('¿Cuánto es 3 - 2?')).toBeTruthy()
    expect(veredicto().textContent).toBe('')
  })
})

describe('LS388 · el foco tras «Verificar»', () => {
  it('en la vista previa «Verificar» desaparece y el foco va a «Siguiente»', () => {
    act(() => useAppStore.getState().startQuizPreview(config, dos))
    render(<QuizEngine />)
    elegir('1')
    const boton = screen.getByRole('button', { name: 'Verificar' })
    act(() => boton.focus())
    verificar()
    expect(screen.queryByRole('button', { name: 'Verificar' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Siguiente/ }))
  })

  it('si la persona ya estaba en otro control, no se le roba el foco', () => {
    act(() => useAppStore.getState().startQuizPreview(config, dos))
    render(<QuizEngine />)
    elegir('1')
    const opcion = screen.getAllByRole('radio')[0] as HTMLElement
    act(() => opcion.focus())
    verificar()
    expect(document.activeElement).toBe(opcion)
  })

  it('sin vista previa, el mismo botón queda enfocado y pasa a decir «Siguiente»', () => {
    act(() => useAppStore.getState().startQuiz(config, dos))
    render(<QuizEngine />)
    elegir('1')
    act(() => screen.getByRole('button', { name: 'Verificar' }).focus())
    verificar()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /Siguiente/ }))
  })
})
