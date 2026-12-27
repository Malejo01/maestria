// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQC7.3 · La pestaña que quedó de otra persona no dice «Tarea entregada»: una sola pantalla y a Mis tareas. */
const m = vi.hoisted(() => ({ estado: undefined as unknown, ir: vi.fn(), crear: vi.fn() }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: m.crear }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({
  usePendientesDeGuardado: () => ({ cola: { mirar: () => () => {}, estado: () => m.estado, encolar: () => true, suscribir: () => () => {}, reintentarTodos: () => {} }, viewerId: 'guest_ana' }),
}))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { QuizEngine } from './quiz-engine'
import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { useEntradaDeAtras } from '@/hooks/use-atras-de-la-capa'
import { cargarBorrador } from '@/lib/borrador-cuestionario'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const TITULO = 'Esta pantalla quedó de antes'
const TEXTO = 'En este dispositivo ahora entró otra persona. Lo último que hiciste acá no se envió.'
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: '', options: ['cero', 'uno'] } as unknown as Question
const tarea = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2, assignmentId: 12, classroomId: 4, correccionEnServidor: true, tipo: 'tarea', pistasEnTareas: true, duenio: 'guest_ana' } as unknown as QuizConfig
const deOtra = () => new Response(JSON.stringify({ error: 'Ahora entró otra persona', codigo: 'resultado_de_otra_cuenta' }), { status: 409 })

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  localStorage.clear()
  m.estado = undefined
  vi.stubGlobal('location', { replace: m.ir })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  act(() => useAppStore.getState().resetQuiz())
})

const abrir = () => {
  act(() => {
    useAppStore.getState().setActiveView('quiz')
    useAppStore.getState().startQuiz(tarea, [pregunta, { ...pregunta, id: 'q2' }])
  })
  render(<QuizEngine />)
}
const verificar = async () => {
  act(() => screen.getAllByRole('radio')[1].click())
  await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
}
const esLaDeAntes = () => {
  expect(screen.getByRole('heading', { name: TITULO })).toBeTruthy()
  expect(screen.getByText(TEXTO)).toBeTruthy()
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Ir a mis tareas'])
  fireEvent.click(screen.getByRole('button', { name: 'Ir a mis tareas' }))
  // Con recarga: la lista de atrás es de la persona anterior.
  expect(m.ir).toHaveBeenCalledWith('/aulas')
}

describe('EQC7.3 · en el cuestionario', () => {
  it('al corregir: una sola pantalla, sin reintentar, y el borrador queda', async () => {
    let correcciones = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (!String(url).includes('/corregir')) return new Response('{}')
      // La primera corrige bien; en la segunda ya entró otra persona.
      return ++correcciones === 1 ? new Response(JSON.stringify({ isCorrect: true, pregunta })) : deOtra()
    }))
    abrir()
    await verificar()
    await act(async () => screen.getByRole('button', { name: /Siguiente/ }).click())
    await verificar()
    await waitFor(() => expect(screen.getByRole('heading', { name: TITULO })).toBeTruthy())
    esLaDeAntes()
    expect(cargarBorrador(localStorage, 'guest_ana', 'tarea-12')?.answers).toHaveLength(1)
  })

  it('al pedir una pista, también', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => deOtra()))
    abrir()
    await act(async () => screen.getByRole('button', { name: /pista/i }).click())
    await waitFor(() => expect(screen.getByRole('heading', { name: TITULO })).toBeTruthy())
    esLaDeAntes()
  })

  it('otro 409 no cambia nada', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"x","codigo":"otra_cosa"}', { status: 409 })))
    abrir()
    await verificar()
    expect(screen.queryByRole('heading', { name: TITULO })).toBeNull()
  })
})

describe('EQC7.3 · en los resultados', () => {
  const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: 'q', isCorrect: true, topic: 't1', topicName: 'T', explanation: '', options: ['cero', 'uno'], selectedAnswer: 1, correctAnswer: 1 } as unknown as Answer
  const dibujar = () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    act(() => useAppStore.setState({ currentQuiz: { config: tarea, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: '2026-12-26T18:00:00Z' } }))
    render(<ResultsScreen />)
  }

  it('si al guardar es de otra persona: ni «entregada» ni nota', () => {
    m.estado = { tipo: 'de-otra-cuenta' }
    dibujar()
    expect(document.body.textContent).not.toMatch(/entregada|de 10|Practicar/)
    esLaDeAntes()
  })

  it('EQC6.5: «atrás» va a Mis tareas aunque la pantalla llegue así desde el principio', async () => {
    m.estado = { tipo: 'de-otra-cuenta' }
    window.history.replaceState({ __NA: true }, '')
    vi.stubGlobal('location', { replace: m.ir, href: window.location.href })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    act(() => useAppStore.setState({ currentQuiz: { config: tarea, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: '2026-12-26T18:00:00Z' } }))
    const Capa = () => {
      useEntradaDeAtras(true)
      return <ResultsScreen />
    }
    render(<Capa />)
    act(() => window.history.back())
    await waitFor(() => expect(m.ir).toHaveBeenCalledWith('/aulas'))
  })

  it('«la tarea cambió» sigue como estaba', () => {
    m.estado = { tipo: 'error', mensaje: 'Tu docente cambió esta tarea', codigo: 'tarea_cambiada' }
    dibujar()
    expect(screen.queryByRole('heading', { name: TITULO })).toBeNull()
  })
})
