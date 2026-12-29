// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** EQE5.11 · La revancha de «Me preparo solo» sale por la materia (cuenta en su cupo y usa su banco) y sin cupo no se ofrece. */
const toast = vi.hoisted(() => vi.fn())
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { olvidarEnvios } from '@/lib/envio-autodidacta'
import { PANTALLA_DE_RESULTADOS as PR, PORTAL_MATERIA } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const mal = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 1, isCorrect: false, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones', explanation: 'x', options: pregunta.options } as unknown as Answer
const base = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1 }
const portal = { slug: 'instituto-ficticio', nombre: 'Instituto Ficticio' }

const abrir = (extra: object) =>
  act(() => useAppStore.setState({ currentQuiz: { config: { ...base, ...extra } as unknown as QuizConfig, questions: [pregunta], currentIndex: 0, answers: [mal], startedAt: '2026-12-29T10:00:00.000Z' } }))

const pedidos: Record<string, unknown>[] = []
function red(quedan: number | null | 'falla', generar: () => Response = () => new Response(JSON.stringify({ questions: [pregunta] }), { status: 200 })) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/api/generate-quiz')) {
      pedidos.push(JSON.parse(String(init?.body)))
      return generar()
    }
    if (String(url).endsWith('/api/autodidacta/7')) {
      if (quedan === 'falla') return new Response('{}', { status: 500 })
      return new Response(JSON.stringify({ id: 7, resultados: 0, estados: [], fechaExamen: null, acceso: { pase: null, quedan: { diagnostico: 0, practica: quedan, simulacro: 0 } } }), { status: 200 })
    }
    return new Response('{}', { status: 200 })
  }))
}
const boton = (nombre: string = PR.revanchaDeTodo) => screen.queryByRole('button', { name: nombre })
const asentar = () => act(async () => { await new Promise((r) => setTimeout(r, 20)) })

beforeEach(() => { olvidarEnvios(); pedidos.length = 0; toast.mockClear() })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · la revancha de la materia', () => {
  it.each([['con cuenta', {}, PR.revanchaDeTodo], ['en el portal', { portal }, PORTAL_MATERIA.rehacerCuestionario]])('%s, el pedido lleva la materia y el tipo', async (_, extra, nombre) => {
    red(2)
    abrir({ autodidacta: { programId: 7, tipo: 'practica', ...extra } })
    render(<ResultsScreen />)
    await asentar()
    fireEvent.click(boton(nombre)!)
    await waitFor(() => expect(pedidos).toHaveLength(1))
    expect(pedidos[0]).toMatchObject({ teacherProgramId: 7, autodidactaTipo: 'practica' })
  })

  it('sin prácticas en el cupo, no se ofrece', async () => {
    red(0)
    abrir({ autodidacta: { programId: 7, tipo: 'practica' } })
    render(<ResultsScreen />)
    await waitFor(() => expect(boton()).toBeNull())
  })

  it.each([['con pase', null], ['si no se pudo leer la materia', 'falla']] as const)('%s, se ofrece', async (_, quedan) => {
    red(quedan)
    abrir({ autodidacta: { programId: 7, tipo: 'practica' } })
    render(<ResultsScreen />)
    await asentar()
    expect(boton()).toBeTruthy()
  })

  it('si el servidor dice que no queda, se muestra su motivo', async () => {
    red('falla', () => new Response(JSON.stringify({ questions: [], error: 'Se renueva el 1 de enero.', pase: true }), { status: 402 }))
    abrir({ autodidacta: { programId: 7, tipo: 'practica' } })
    render(<ResultsScreen />)
    await asentar()
    fireEvent.click(boton()!)
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: 'Se renueva el 1 de enero.' })))
  })

  it('la práctica libre sigue igual: sin materia', async () => {
    red(0)
    abrir({})
    render(<ResultsScreen />)
    await asentar()
    fireEvent.click(boton()!)
    await waitFor(() => expect(pedidos).toHaveLength(1))
    expect(pedidos[0]).not.toHaveProperty('teacherProgramId')
    expect(pedidos[0]).not.toHaveProperty('autodidactaTipo')
  })
})
