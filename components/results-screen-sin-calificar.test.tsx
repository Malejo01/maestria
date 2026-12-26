// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

/** EQB33.1 · Cortas sin calificar: se dicen, y el porcentaje aclara sobre cuántas es. La nota, como en la tarjeta. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: id, explanation: 'x', options: ['a', 'b'], correctAnswer: 0 }) as Question
const resp = (id: string, ok: boolean, sinCalificar = false) =>
  ({ questionId: id, type: sinCalificar ? 'short_answer' : 'multiple_choice', selectedAnswer: 0, correctAnswer: 0, isCorrect: ok, ...(sinCalificar ? { gradingStatus: 'ungraded', selectedText: 'x', acceptedAnswers: ['y'] } : {}), questionText: id, topic: 't1', topicName: 'T' }) as unknown as Answer

function dibujar(respuestas: Answer[], extra: Partial<QuizConfig> = { assignmentId: 3 } as Partial<QuizConfig>) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  const config = { subject: 's', subjectName: 'Mate', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: respuestas.length, ...extra } as unknown as QuizConfig
  act(() => {
    useAppStore.getState().startQuiz(config, respuestas.map((r) => q(r.questionId)))
    for (const r of respuestas) useAppStore.getState().answerQuestion(r)
  })
  render(<ResultsScreen />)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const tresYDosSinCalificar = [resp('a', true), resp('b', true), resp('c', false), resp('d', false, true), resp('e', false, true)]

describe('ResultsScreen · EQB33.1', () => {
  it('en una práctica libre dice cuántas quedaron y sobre cuántas es el porcentaje', () => {
    dibujar(tresYDosSinCalificar, {})
    expect(document.body.textContent).not.toContain('tu docente')
  })

  it('la nota se escribe como en la tarjeta de la tarea (un decimal)', () => {
    dibujar(tresYDosSinCalificar)
    expect(screen.getByText('6,7')).toBeTruthy()
    expect(screen.queryByText('6,67')).toBeNull()
  })

  it('con todo calificado, como siempre', () => {
    dibujar([resp('a', true), resp('b', false)])
    expect(screen.getByText('1 de 2 correctas')).toBeTruthy()
    expect(screen.getByText('50% de aciertos')).toBeTruthy()
  })
})

describe('EQB36.1 · en una tarea sin nada calificado', () => {
  const todas = [resp('a', false, true), resp('b', false, true)]

  it('no hay nota ni aprobado: dice que espera a la docente, como el historial', () => {
    dibujar(todas)
    expect(screen.getByText('Espera que tu docente la corrija')).toBeTruthy()
    expect(screen.getByText('Tarea entregada')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/\/10|de 2 correctas|% de aciertos|A seguir practicando|Seguí practicando/)
  })

  it('una práctica libre sin nada calificado no promete una corrección', () => {
    dibujar(todas, {})
    expect(document.body.textContent).not.toContain('Espera que tu docente la corrija')
  })
})

describe('EQB36.1c · una corta pendiente y el resto sin responder', () => {
  it('muestra la nota por ahora, como el historial y la docente: lo no respondido es error', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    const config = { subject: 's', subjectName: 'Mate', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: 3, assignmentId: 3 } as unknown as QuizConfig
    act(() => {
      useAppStore.getState().startQuiz(config, ['a', 'b', 'c'].map(q))
      useAppStore.getState().answerQuestion(resp('a', false, true))
    })
    render(<ResultsScreen />)
    expect(screen.queryByText('Espera que tu docente la corrija')).toBeNull()
    expect(screen.getByText('/10')).toBeTruthy()
    expect(screen.getByText('Por ahora: 0 de 2 bien en lo corregido; falta 1 que corrige tu docente')).toBeTruthy()
  })
})

describe('EQB37.1 · sin nada corregido no hay recuadros en cero', () => {
  it('no muestra «Correctas» ni «Incorrectas»', () => {
    dibujar([resp('a', false, true), resp('b', false, true)])
    expect(screen.queryByText('Correctas')).toBeNull()
    expect(screen.queryByText('Incorrectas')).toBeNull()
  })

  it('con algo corregido siguen', () => {
    dibujar(tresYDosSinCalificar)
    expect(screen.getByText('Correctas')).toBeTruthy()
    expect(screen.getByText('Incorrectas')).toBeTruthy()
  })
})

describe('EQB39.2 · con algo corregido y algo pendiente no se festeja la nota', () => {
  const tresBienYDos = [resp('a', true), resp('b', true), resp('c', true), resp('d', false, true), resp('e', false, true)]

  it('dice por ahora y lo que falta, sin insignia de excelente', () => {
    dibujar(tresBienYDos)
    expect(screen.getByText('Tarea entregada')).toBeTruthy()
    expect(screen.getByText('Nota por ahora')).toBeTruthy()
    expect(screen.getByText('Por ahora: 3 de 3 bien en lo corregido; faltan 2 que corrige tu docente')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Excelente|sobresaliente|% de aciertos/)
    expect(confeti).not.toHaveBeenCalled()
  })

  it('tampoco se reta cuando lo corregido salió mal', () => {
    dibujar([resp('a', false), resp('d', false, true)])
    expect(screen.getByText('Por ahora: 0 de 1 bien en lo corregido; falta 1 que corrige tu docente')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Seguí practicando|Repasá los temas/)
  })
})
