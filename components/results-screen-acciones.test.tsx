// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

/**
 * LS118a3 · Las acciones de abajo (`role="region"`, «Qué hacer ahora») no se apilan con `space-y`: ese margen se le pone a todo hijo menos el último, y la región viva
 * de `PracticaExtra` (un `sr-only` absoluto que siempre está montado) pasaba a ser el último hijo sin mostrar nada, con lo que el hermano anterior ganaba 10 px.
 * Con `flex flex-col gap-2.5` el espacio lo ponen solo los hijos que ocupan lugar: un hijo absoluto no lo cuenta ni lo mueve. Se mira la estructura, no píxeles (jsdom no maqueta).
 */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
// Lo que importa de PracticaExtra para esto: sin tope ni práctica deja SOLO la región viva (un `p` sr-only) en el lugar del hijo.
// PracticaExtra queda reemplazada por lo único que deja en pantalla cuando no muestra nada: su región sr-only. El test fija la ESTRUCTURA
// del contenedor (flex-col con gap, sin space-y), no el comportamiento de la región real, que prueba practica-extra.test.tsx (revisor de LS118a3).
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => <p role="status" data-anuncio="" className="sr-only" /> }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { RESULTADOS } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const simulacro = {
  subject: 'mat',
  subjectName: 'Matemática',
  topics: [{ id: 't1', name: 'Fracciones' }],
  mode: 'practico',
  questionCount: 1,
  assignmentId: 30,
  autodidacta: { programId: 7, tipo: 'simulacro' },
} as unknown as QuizConfig

afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('LS118a3 · ResultsScreen · estructura de las acciones con una región sr-only como último hijo', () => {
  it('sin revancha (simulacro de «Me preparo solo») la región viva queda como último hijo, y el contenedor no usa `space-y`', () => {
    act(() => {
      useAppStore.setState({ currentQuiz: { config: simulacro, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } })
    })
    render(<ResultsScreen />)
    // EQI3: también en «Me preparo solo» va en el contenido y no en la barra fija.
    expect(screen.getByRole('region', { name: RESULTADOS.acciones }).querySelector('[data-anuncio]')).toBeNull()
    const apilado = document.querySelector('main [data-mas-practica]') as HTMLElement
    const region = apilado.querySelector('[data-anuncio]') as HTMLElement
    expect(region, 'PracticaExtra está en las acciones').not.toBeNull()
    // El caso que daba el margen: la región viva es el último hijo (no hay revancha ni la fila de botones).
    expect(apilado.lastElementChild).toBe(region)
    expect(apilado.className).not.toMatch(/space-y/)
    expect(apilado.className).toMatch(/\bflex\b/)
    expect(apilado.className).toMatch(/flex-col/)
    expect(apilado.className).toMatch(/gap-2\.5/)
  })
})
