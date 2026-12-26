// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/**
 * EQC1.2 · La pantalla se monta de nuevo con el mismo cuestionario (la revancha falla y vuelve de «cargando», o se sale por un enlace y
 * se vuelve atrás): la práctica de «Me preparo solo» no se manda otra vez, y el estado del envío queda como estaba.
 */
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { olvidarEnvios } from '@/lib/envio-autodidacta'
import { GUARDADO_DEL_RESULTADO as T } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones', explanation: 'x', options: pregunta.options } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, autodidacta: { programId: 7, tipo: 'practica' } } as QuizConfig

const abrir = (startedAt: string) =>
  act(() => useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt } }))

/** Responde a los envíos con lo que haya en `respuestas` (o 200); el resto de los pedidos, vacío. */
function red(...respuestas: (number | Promise<number>)[]) {
  const envios = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!String(url).includes('/api/autodidacta/7/resultados')) return new Response('{}', { status: 200 })
    envios()
    return new Response('{}', { status: await (respuestas.shift() ?? 200) })
  }))
  return envios
}
const asentar = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

beforeEach(() => olvidarEnvios())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · EQC1.2 · la práctica se guarda una sola vez', () => {
  it('montar, desmontar y volver a montar manda un solo POST', async () => {
    const envios = red()
    abrir('2026-12-26T10:00:00.000Z')
    const primera = render(<ResultsScreen />)
    await asentar()
    primera.unmount()
    render(<ResultsScreen />)
    await asentar()
    expect(envios).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('con el primero fallido, al volver sigue el aviso y «Reintentar» manda otro', async () => {
    const envios = red(500)
    abrir('2026-12-26T10:00:00.000Z')
    const primera = render(<ResultsScreen />)
    await screen.findByRole('alert')
    primera.unmount()
    render(<ResultsScreen />)
    await asentar()
    expect(envios).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('alert').textContent).toContain(T.noSeGuardoElAvance)
    fireEvent.click(screen.getByRole('button', { name: T.reintentar }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(envios).toHaveBeenCalledTimes(2)
  })

  it('un 400 sigue sin ofrecer reintento al volver', async () => {
    const envios = red(400)
    abrir('2026-12-26T10:00:00.000Z')
    const primera = render(<ResultsScreen />)
    await screen.findByRole('alert')
    primera.unmount()
    render(<ResultsScreen />)
    await asentar()
    expect(screen.getByRole('alert')).toBeDefined()
    expect(screen.queryByRole('button', { name: T.reintentar })).toBeNull()
    expect(envios).toHaveBeenCalledTimes(1)
  })

  it('si volvió con el envío en curso y después falla, avisa en la pantalla nueva', async () => {
    let responder: (status: number) => void = () => {}
    const envios = red(new Promise<number>((r) => { responder = r }))
    abrir('2026-12-26T10:00:00.000Z')
    const primera = render(<ResultsScreen />)
    await asentar()
    primera.unmount()
    render(<ResultsScreen />)
    expect(screen.queryByRole('alert')).toBeNull()
    await act(async () => { responder(500) })
    expect((await screen.findByRole('alert')).textContent).toContain(T.noSeGuardoElAvance)
    expect(envios).toHaveBeenCalledTimes(1)
  })

  it('un cuestionario nuevo de la misma materia manda el suyo', async () => {
    const envios = red()
    abrir('2026-12-26T10:00:00.000Z')
    const primera = render(<ResultsScreen />)
    await asentar()
    primera.unmount()
    abrir('2026-12-26T10:05:00.000Z')
    render(<ResultsScreen />)
    await asentar()
    expect(envios).toHaveBeenCalledTimes(2)
  })
})
