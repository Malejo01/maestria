// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** Decisión 1 de la tanda P (ronda T · A4): la pantalla de resultados sin Revancha en lo que tiene nota. */
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => <p>Practicar otra vez con preguntas nuevas</p> }))

import { ResultsScreen } from './results-screen'
import { RESULTADOS } from '@/lib/textos'
import { useAppStore } from '@/lib/store'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = {
  id: 'q1',
  type: 'multiple_choice',
  topic: 't1',
  topicName: 'Fracciones',
  question: '¿Cuánto es 1/2 + 1/2?',
  explanation: 'Un entero.',
  options: ['0', '1', '2', '3'],
  correctAnswer: 1,
}
const errada = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 1, isCorrect: false, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones', explanation: 'x', options: pregunta.options } as unknown as Answer
const base: QuizConfig = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 }

function mostrar(config: QuizConfig) {
  act(() => {
    useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [errada], startedAt: null } })
  })
  render(<ResultsScreen />)
}

afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen — la Revancha', () => {
  it('práctica libre desaprobada: "Tomar revancha de todo el cuestionario"', () => {
    mostrar(base)
    expect(screen.queryByText(/Tomar revancha/)).not.toBeNull()
  })

  it('tarea desaprobada: sin Revancha, con "Practicar otra vez"', () => {
    mostrar({ ...base, assignmentId: 12, classroomId: 4 })
    expect(screen.queryByText(/revancha/i)).toBeNull()
    expect(screen.queryByText('Practicar otra vez con preguntas nuevas')).not.toBeNull()
  })

  it('diagnóstico (es una tarea): sin Revancha', () => {
    mostrar({ ...base, assignmentId: 30, classroomId: 4, devolucion: 'al_final' } as QuizConfig)
    expect(screen.queryByText(/revancha/i)).toBeNull()
  })
})

describe('ResultsScreen — AO4 · sin racha', () => {
  it('no muestra racha ni "cuestionarios seguidos", aunque el navegador guarde una', () => {
    act(() => useAppStore.getState().setStreak(4))
    mostrar(base)
    expect(screen.queryByText(/racha/i)).toBeNull()
    expect(screen.queryByText(/seguidos?/i)).toBeNull()
  })
})

describe('ResultsScreen — AU6c · «Ver» baja hasta la lista', () => {
  it('al abrir «Incorrectas» desplaza hasta la lista, y el contenido deja el alto de la barra fija abajo', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    mostrar(base)
    expect(scroll).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Incorrectas/ }))
    expect(scroll).toHaveBeenCalledTimes(1)
    expect(screen.getByText(RESULTADOS.tituloParaRepasar)).toBeTruthy()
    expect(document.querySelector('main')!.className).toContain('var(--alto-barra-de-accion')
  })
})

describe('ResultsScreen — BE2 · la práctica sin nota no muestra porcentaje ni nota ni rojo', () => {
  it('práctica libre: «0 de 1 bien», sin «%», sin «/10» y sin las clases de «flojo»', () => {
    mostrar(base)
    const texto = document.body.textContent ?? ''
    expect(texto).toMatch(/0 de 1 bien/)
    expect(texto).not.toMatch(/%/)
    expect(texto).not.toMatch(/\/10/)
    expect(document.querySelector('[data-resultado-practica]')?.className).not.toMatch(/flojo/)
    const tarjeta = document.querySelector('[data-resultado-practica]')?.closest('div')
    expect(tarjeta?.className).not.toMatch(/flojo/)
  })

  it('una tarea con nota sigue mostrando la nota y el porcentaje', () => {
    mostrar({ ...base, assignmentId: 12, classroomId: 4 })
    const texto = document.body.textContent ?? ''
    expect(texto).toMatch(/\/10/)
    expect(texto).toMatch(/% de aciertos/)
    expect(document.querySelector('[data-resultado-practica]')).toBeNull()
  })
})

describe('ResultsScreen — BE2 · sin rojo en nada de la práctica sin nota', () => {
  it('ni la tarjeta «Incorrectas» ni la revancha usan «flojo»', () => {
    mostrar(base)
    expect(screen.queryByText(/Tomar revancha/)).not.toBeNull()
    expect(document.querySelector('main')?.innerHTML).not.toMatch(/flojo/)
    expect(document.querySelector('header')?.innerHTML).not.toMatch(/flojo/)
    expect(document.body.innerHTML).not.toMatch(/bg-flojo|text-flojo|border-flojo/)
  })
})

describe('ResultsScreen — BE6 · la lista de errores de una práctica sin nota no es roja', () => {
  it('sin nota: «Para repasar» y ninguna clase destructive en la lista', () => {
    mostrar(base)
    fireEvent.click(screen.getByRole('button', { name: /Incorrectas/ }))
    expect(screen.getByText(RESULTADOS.tituloParaRepasar)).toBeTruthy()
    const lista = screen.getByText(RESULTADOS.tituloParaRepasar).closest('div')!
    // El botón vendored lleva `aria-invalid:...destructive`, que no se aplica: se ignora.
    expect(lista.innerHTML.replace(/aria-invalid:\S*destructive\S*/g, '')).not.toMatch(/destructive/)
    expect(lista.innerHTML).toMatch(/accion-tenue/)
  })
  it('con nota: «Respuestas incorrectas»', () => {
    mostrar({ ...base, assignmentId: 12, classroomId: 4 })
    fireEvent.click(screen.getByRole('button', { name: /Incorrectas/ }))
    expect(screen.getByText(RESULTADOS.tituloIncorrectas)).toBeTruthy()
    // Con nota, la lista sigue con el tratamiento de «error» (destructive).
    const lista = screen.getByText(RESULTADOS.tituloIncorrectas).closest('div')!
    expect(lista.innerHTML).toMatch(/border-destructive/)
  })
})

describe('EQC14.3 · el pie fijo solo tiene las salidas', () => {
  const pie = () => document.querySelector('[data-quiz-action-bar]') as HTMLElement
  const antes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)
  it.each([
    ['tarea', { ...base, assignmentId: 12, classroomId: 4 }, 'Practicar otra vez con preguntas nuevas'],
    ['práctica desaprobada', base, /Tomar revancha/],
  ])('%s: lo demás va en el contenido, después de la nota y antes del detalle de respuestas', (_caso, config, texto) => {
    mostrar(config as QuizConfig)
    const nodo = screen.getByText(texto)
    expect(pie().contains(nodo)).toBe(false)
    expect(document.querySelector('main')!.contains(nodo)).toBe(true)
    const detalle = screen.getByRole('button', { name: /incorrectas/i })
    expect(antes(document.querySelector('[data-resultado-actualizado]')!, nodo)).toBe(true)
    expect(antes(nodo, detalle)).toBe(true)
  })
})
