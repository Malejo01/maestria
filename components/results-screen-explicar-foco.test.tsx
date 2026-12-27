// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQC1.6 · «Explicame el error»: con teclado, al cerrar la ventana el foco no cae en <body>. */
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { RESULTADOS, PANTALLA_DE_RESULTADOS as PR } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'x', options: ['0', '1'], correctAnswer: 1 } as Question
const mal = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: false, topic: 't1', topicName: 'Fracciones', selectedAnswer: 0, correctAnswer: 1, options: ['0', '1'], explanation: '' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 } as unknown as QuizConfig

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  act(() => useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [mal], startedAt: null } }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

/** Abre la lista de errores, toca «Explicame el error» con el foco puesto y responde cuando la ventana ya está abierta. */
async function pedir(respuesta: () => Response) {
  let soltar: () => void = () => {}
  const espera = new Promise<void>((r) => { soltar = r })
  const pedidos = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!String(url).includes('/api/explain-error')) return new Response('{}')
    pedidos()
    await espera
    return respuesta()
  }))
  render(<ResultsScreen />)
  fireEvent.click(screen.getByRole('button', { name: new RegExp(PR.incorrectas) }))
  const boton = screen.getByRole('button', { name: RESULTADOS.explicarError }) as HTMLButtonElement
  boton.focus()
  act(() => boton.click())
  expect(boton.disabled).toBe(false)
  expect(boton.getAttribute('aria-disabled')).toBe('true')
  act(() => boton.click())
  expect(pedidos).toHaveBeenCalledTimes(1)
  await act(async () => soltar())
  return boton
}
async function cerrar() {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  await act(async () => { await dejarPasar(10) })
}

describe('ResultsScreen · EQC1.6 · el foco al cerrar «Explicame el error»', () => {
  it('si la explicación llegó (el botón ya no está), queda en ella', async () => {
    await pedir(() => new Response(JSON.stringify({ explanation: 'La explicación pedida.' })))
    await cerrar()
    const activo = document.activeElement as HTMLElement
    expect(activo).not.toBe(document.body)
    expect(activo.textContent).toContain('La explicación pedida.')
  })

  it('si falló, vuelve al botón', async () => {
    const boton = await pedir(() => new Response('{}', { status: 500 }))
    await cerrar()
    expect(document.activeElement).toBe(boton)
  })
})
