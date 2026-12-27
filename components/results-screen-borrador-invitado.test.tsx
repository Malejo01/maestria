// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'

/** CP6 · El invitado del portal (sin sesión ni aula) termina un cuestionario: su borrador no puede quedar tapando la materia. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
const sesion = vi.hoisted(() => ({ actual: { data: null as unknown, status: 'unauthenticated' as string } }))
vi.mock('next-auth/react', () => ({ useSession: () => sesion.actual }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
const pendientes = vi.hoisted(() => ({ actual: { cola: null as unknown, viewerId: null as string | null } }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => pendientes.actual }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'invitado-1' }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { almacenDelNavegador, armarBorrador, cargarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = (autodidacta: object) =>
  ({ subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, autodidacta }) as unknown as QuizConfig

function terminarConBorrador(c: QuizConfig) {
  const estado = { config: c, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }
  const borrador = armarBorrador(estado, { ahora: new Date() })
  if (borrador) guardarBorrador(almacenDelNavegador(), 'invitado-1', borrador)
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  act(() => {
    useAppStore.setState({ currentQuiz: estado })
  })
  render(<ResultsScreen />)
}

beforeEach(() => {
  window.localStorage.clear()
  pendientes.actual = { cola: null, viewerId: null }
  sesion.actual = { data: null, status: 'unauthenticated' }
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('CP6 · el borrador de un cuestionario terminado sin guardado', () => {
  it('el invitado sin sesión ni aula descarta el borrador de la materia al ver el resultado', () => {
    const c = config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } })
    const estado = { config: c, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }
    const borrador = armarBorrador(estado, { ahora: new Date() })
    expect(borrador?.id).toBe('materia-7')
    terminarConBorrador(c)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'materia-7')).toBeNull()
  })

  it('la práctica libre del invitado también descarta su borrador', () => {
    terminarConBorrador({ subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'practica')).toBeNull()
  })

  const practica = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 }

  it('con sesión y sin aula, este efecto no toca el borrador (queda hasta que el pendiente se escribe)', () => {
    sesion.actual = { data: { user: { id: 'u1' } }, status: 'authenticated' }
    terminarConBorrador(practica as unknown as QuizConfig)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'practica')).not.toBeNull()
  })

  it('con la sesión todavía cargando, el borrador sigue', () => {
    sesion.actual = { data: null, status: 'loading' }
    terminarConBorrador(practica as unknown as QuizConfig)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'practica')).not.toBeNull()
  })

  it('con previewOnly no se toca nada', () => {
    // armarBorrador no arma borradores de una vista previa: se siembra uno a mano para probar que el efecto no lo toca.
    const base = { config: practica as unknown as QuizConfig, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null }
    const borrador = armarBorrador(base, { ahora: new Date() })
    expect(borrador?.id).toBe('practica')
    if (borrador) guardarBorrador(almacenDelNavegador(), 'invitado-1', borrador)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    act(() => {
      useAppStore.setState({ currentQuiz: { ...base, config: { ...practica, previewOnly: true } as unknown as QuizConfig } })
    })
    render(<ResultsScreen />)
    expect(cargarBorrador(almacenDelNavegador(), 'invitado-1', 'practica')).not.toBeNull()
  })
})

describe('EQD4.3 · la invitada de un portal', () => {
  it.each([
    ['del portal', { programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }, 0],
    ['de una cuenta que perdió la sesión', { programId: 7, tipo: 'practica' }, 1],
  ])('%s: con una cuenta recordada en el navegador, encola %s', (_n, autodidacta, veces) => {
    const encolar = vi.fn(() => true)
    pendientes.actual = { cola: { encolar, estado: () => undefined, mirar: () => () => {}, suscribir: () => () => {} }, viewerId: 'cuenta-1' }
    terminarConBorrador(config(autodidacta))
    expect(encolar).toHaveBeenCalledTimes(veces)
  })
})
