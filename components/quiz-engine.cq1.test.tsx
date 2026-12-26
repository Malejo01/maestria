// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
import { act, cleanup, render, screen } from '@testing-library/react'
import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import type { Question, QuizConfig } from '@/lib/types'

/** CQ1 (D2) · El diagnóstico de «Me preparo solo» se cobra al responder la primera pregunta: un solo POST /uso. */
const COBRO = { emitidoEn: 1_800_000_000_000, firma: 'firma-de-prueba' }
const configDe = (tipo: 'diagnostico' | 'practica' | 'simulacro', cobro?: typeof COBRO) =>
  ({
    subject: 'autodidacta-7',
    subjectName: 'Matemática',
    topics: [{ id: 't1', name: 'T' }],
    mode: 'mixto',
    questionCount: 5,
    devolucion: 'al_final',
    autodidacta: { programId: 7, tipo, ...(cobro ? { cobro } : {}) },
  }) as unknown as QuizConfig
const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: 'x', options: ['uno', 'dos'], correctAnswer: 0 }) as Question
const PREGUNTAS = ['a', 'b', 'c', 'd', 'e'].map(q)

const store = () => useAppStore.getState()
/** Responde la pregunta de pantalla (sin devolución: responder pasa a la siguiente). */
async function responder() {
  act(() => void screen.getAllByRole('radio')[0].click())
  await act(async () => void screen.getByRole('button', { name: /Siguiente|Ver resultados|Responder|Verificar/ }).click())
}
const usos = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.filter((c) => String(c[0]).includes('/api/autodidacta/7/uso'))

function montar(config: QuizConfig) {
  act(() => store().startQuiz(config, PREGUNTAS))
  render(<QuizEngine />)
  act(() => void screen.getByRole('button', { name: 'Empezar' }).click()) // el aviso de diagnóstico
}

let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, cobrado: true }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('confirm', () => true)
})
afterEach(() => {
  cleanup()
  act(() => store().resetQuiz())
  vi.unstubAllGlobals()
})

describe('QuizEngine · CQ1 · el cobro del diagnóstico', () => {
  it('0 pedidos a /uso antes de responder', () => {
    montar(configDe('diagnostico', COBRO))
    expect(usos(fetchMock)).toHaveLength(0)
  })

  it('exactamente 1 al responder la primera, con el cobro firmado y nada más; responder más no manda otro', async () => {
    montar(configDe('diagnostico', COBRO))
    await responder()
    expect(usos(fetchMock)).toHaveLength(1)
    const [url, init] = usos(fetchMock)[0] as [string, RequestInit]
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual(COBRO)
    expect(url).toBe('/api/autodidacta/7/uso')
    await responder()
    await responder()
    expect(usos(fetchMock)).toHaveLength(1)
  })

  it('sin cobro, o en práctica y simulacro, no manda nada', async () => {
    montar(configDe('diagnostico'))
    await responder()
    cleanup()
    act(() => store().resetQuiz())
    montar(configDe('practica', COBRO))
    await responder()
    expect(usos(fetchMock)).toHaveLength(0)
  })

  it('si el pedido falla (500 o sin red), no rompe el cuestionario y la respuesta siguiente lo reintenta', async () => {
    fetchMock.mockImplementationOnce(async () => new Response('{}', { status: 500 }))
    montar(configDe('diagnostico', COBRO))
    await responder()
    expect(usos(fetchMock)).toHaveLength(1)
    expect(screen.queryByRole('alert')).toBeNull()
    await responder()
    expect(usos(fetchMock)).toHaveLength(2)
    await responder()
    expect(usos(fetchMock)).toHaveLength(2)
  })

  it('sin red tampoco rompe: no hay alerta y se reintenta con la siguiente', async () => {
    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError('Failed to fetch')
    })
    montar(configDe('diagnostico', COBRO))
    await responder()
    expect(screen.queryByRole('alert')).toBeNull()
    await responder()
    expect(usos(fetchMock)).toHaveLength(2)
  })
})
