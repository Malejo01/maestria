// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { ETIQUETAS_ACCESIBLES, MOTOR_DEL_CUESTIONARIO as ME } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

/** EQC7.1 · Sin red, lo respondido en una tarea no sale como mal, y «Reintentar la corrección» queda a la vista. */
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/4 + 1/4?', explanation: '', options: ['uno', 'dos'] } as unknown as Question
const tarea = { subject: 'classroom-4', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2, assignmentId: 12, classroomId: 4, correccionEnServidor: true } as QuizConfig

const bajadas: Element[] = []
beforeEach(() => {
  bajadas.length = 0
  Element.prototype.scrollIntoView = function (this: Element) {
    bajadas.push(this)
  }
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).includes('/corregir')) throw new TypeError('sin red')
    return new Response('{}')
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQC7.1 · sin red al verificar', () => {
  it('la opción queda elegida y sin corregir, y la pantalla baja hasta «Reintentar la corrección»', async () => {
    act(() => useAppStore.getState().startQuiz(tarea, [pregunta, { ...pregunta, id: 'q2' }]))
    render(<QuizEngine />)
    act(() => screen.getAllByRole('radio')[0].click())
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    expect(screen.getByRole('radio', { name: `A. uno ${ETIQUETAS_ACCESIBLES.correccion.sinCorregir}` })).toBeTruthy()
    expect(bajadas).toContain(screen.getByRole('button', { name: ME.reintentarCorreccion }))
  })

  it('mientras corrige no se cambia la elegida: la que queda a la vista es la que se mandó', async () => {
    let cortar!: () => void
    vi.stubGlobal('fetch', vi.fn((url: string) => (String(url).includes('/corregir') ? new Promise((_, mal) => (cortar = () => mal(new TypeError('sin red')))) : Promise.resolve(new Response('{}')))))
    act(() => useAppStore.getState().startQuiz(tarea, [pregunta, { ...pregunta, id: 'q2' }]))
    render(<QuizEngine />)
    act(() => screen.getAllByRole('radio')[0].click())
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    act(() => screen.getAllByRole('radio')[1].click())
    await act(async () => cortar())
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false'])
  })
})
