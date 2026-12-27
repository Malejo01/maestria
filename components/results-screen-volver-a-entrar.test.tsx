// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQD5.3 · La franja queda tapada por los resultados: «Volver a entrar» tiene que estar en ellos. */
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
const viewer = vi.hoisted(() => ({ id: 'u1' as string | null }))
const sesion = vi.hoisted(() => ({ status: 'authenticated' }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => viewer.id }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: sesion.status }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { SESION_VENCIDA } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1'], correctAnswer: 1 } as Question
const respuesta = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const tarea = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, assignmentId: 30, classroomId: 4 } as unknown as QuizConfig

const irA = vi.fn()
let corrida = 0
beforeEach(() => {
  corrida += 1
  viewer.id = `v${corrida}`
  sesion.status = 'authenticated'
  localStorage.clear()
  irA.mockClear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401 })))
  Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, pathname: '/aulas', search: '?codigo=ABC', assign: irA } })
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.unstubAllGlobals()
})

const mostrar = (config: QuizConfig, duenio = viewer.id!) => {
  act(() => {
    useAppStore.setState({ currentQuiz: { config: { ...config, duenio }, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: `2026-12-27T16:00:${String(corrida).padStart(2, '0')}.000Z` } })
  })
  return render(<ResultsScreen />)
}
const boton = () => screen.queryByRole('button', { name: SESION_VENCIDA.accion })

describe('EQD5.3 · «Volver a entrar» en los resultados', () => {
  it.each([
    ['una tarea', tarea],
    ['un diagnóstico', { ...tarea, tipo: 'diagnostico', devolucion: 'al_final' } as QuizConfig],
  ])('%s: lleva al ingreso y vuelve a donde estaba, con la entrega guardada', async (_n, config) => {
    mostrar(config)
    await waitFor(() => expect(boton()).not.toBeNull())
    fireEvent.click(boton()!)
    expect(irA).toHaveBeenCalledWith(`/sign-in?callbackUrl=${encodeURIComponent('/aulas?codigo=ABC')}`)
    const claves = Object.keys(localStorage).filter((k) => k.startsWith(claveDePendiente(viewer.id!, '')))
    expect(claves).toHaveLength(1)
  })

  it('el invitado no lo tiene', async () => {
    viewer.id = `guest_${corrida}`
    sesion.status = 'unauthenticated'
    mostrar(tarea)
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe(''))
    await act(async () => {})
    expect(boton()).toBeNull()
  })
})
