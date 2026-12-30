// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { AUTODIDACTA, GUARDADO_DEL_RESULTADO as T, RESULTADOS } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

/** LS336 · Modo «Me preparo solo»: si el resultado no llega al plan, el alumno lo ve y puede reintentar (antes se tragaba el error). */
const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones', explanation: 'x', options: pregunta.options } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, autodidacta: { programId: 7, tipo: 'practica' } } as QuizConfig

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · el resultado del autodidacta no se guarda', () => {
  it('un 500 deja un aviso (role=alert) con «Reintentar ahora»; reintentar vuelve a mandarlo', async () => {
    let estado = 500
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('/api/autodidacta/7/resultados')) return new Response(JSON.stringify({ error: 'x' }), { status: estado })
      return new Response('{}', { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    act(() => useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } }))
    render(<ResultsScreen />)
    const aviso = await screen.findByRole('alert')
    expect(aviso.textContent).toContain(T.noSeGuardoElAvance)
    estado = 200
    fireEvent.click(screen.getByRole('button', { name: T.reintentar }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).includes('/resultados')).length).toBe(2)
  })

  it('sin red también avisa', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (String(url).includes('/resultados')) throw new TypeError('Failed to fetch')
      return new Response('{}', { status: 200 })
    }))
    act(() => useAppStore.setState({ currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } }))
    render(<ResultsScreen />)
    expect((await screen.findByRole('alert')).textContent).toContain(T.noSeGuardoElAvance)
  })
})

describe('EQH2 · «Ver mi plan» con el avance sin guardar', () => {
  const abrir = (respuestas: number[]) => {
    const fetchMock = vi.fn(async (url: string) => new Response('{}', { status: String(url).includes('/resultados') ? (respuestas.shift() ?? 500) : 200 }))
    vi.stubGlobal('fetch', fetchMock)
    act(() => useAppStore.setState({ currentQuiz: { config: { ...config, autodidacta: { programId: 7, tipo: 'diagnostico' } }, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } }))
    render(<ResultsScreen />)
    return () => fetchMock.mock.calls.filter((c) => String(c[0]).includes('/resultados')).length
  }
  const irAlPlan = () => fireEvent.click(screen.getByRole('link', { name: AUTODIDACTA.verMiPlan }))
  const sigueAca = () => useAppStore.getState().currentQuiz.answers.length === 1

  it('lo manda de nuevo y, si tampoco llega, se queda con el foco en «Reintentar»', async () => {
    const envios = abrir([500, 500])
    await screen.findByRole('alert')
    irAlPlan()
    await waitFor(() => expect(document.activeElement?.textContent).toBe(T.reintentar))
    // Con `keepalive`, el envío sobrevive a una recarga o a cerrar la pestaña.
    for (const [url, pedido] of vi.mocked(fetch).mock.calls) if (String(url).includes('/resultados')) expect(pedido?.keepalive).toBe(true)
    expect(envios()).toBe(2)
    expect(sigueAca()).toBe(true)
  })

  it('si esta vez llega, va al plan', async () => {
    const envios = abrir([500, 200])
    await screen.findByRole('alert')
    irAlPlan()
    await waitFor(() => expect(sigueAca()).toBe(false))
    expect(envios()).toBe(2)
  })

  it('un 400 no lo deja encerrado: reintentar no serviría', async () => {
    const envios = abrir([400])
    await screen.findByRole('alert')
    irAlPlan()
    await waitFor(() => expect(sigueAca()).toBe(false))
    expect(envios()).toBe(1)
  })
})

describe('CQ1 · ResultsScreen · el diagnóstico lleva su cobro', () => {
  const COBRO = { emitidoEn: 1_800_000_000_000, firma: 'firma-de-prueba' }
  const cuerpoDeResultados = async (autodidacta: NonNullable<QuizConfig['autodidacta']>) => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    act(() => useAppStore.setState({ currentQuiz: { config: { ...config, autodidacta }, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } }))
    render(<ResultsScreen />)
    await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('/resultados'))).toBe(true))
    const llamada = fetchMock.mock.calls.find((c) => String(c[0]).includes('/resultados'))!
    return JSON.parse(String(llamada[1]?.body)) as Record<string, unknown>
  }

  it('el diagnóstico manda el cobro tal como llegó', async () => {
    expect((await cuerpoDeResultados({ programId: 7, tipo: 'diagnostico', cobro: COBRO })).cobro).toEqual(COBRO)
  })

  it('la práctica no manda cobro aunque lo tuviera', async () => {
    expect(await cuerpoDeResultados({ programId: 7, tipo: 'practica', cobro: COBRO })).not.toHaveProperty('cobro')
  })
})

describe('EQG1 · el diagnóstico cuyo avance no se guardó', () => {
  const mostrar = (estado: number) => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response('{}', { status: String(url).includes('/resultados') ? estado : 200 })))
    act(() => useAppStore.setState({ currentQuiz: { config: { ...config, autodidacta: { programId: 7, tipo: 'diagnostico' } }, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } }))
    render(<ResultsScreen />)
  }
  const titulo = () => screen.getByRole('heading', { level: 1 }).textContent

  it('no dice que el plan ya está armado', async () => {
    mostrar(400)
    await screen.findByRole('alert')
    expect(titulo()).toBe(RESULTADOS.autodidacta.diagnosticoSinGuardar.titulo)
    expect(document.body.textContent).not.toContain(RESULTADOS.autodidacta.diagnostico.titulo)
  })

  it('mientras se guarda tampoco afirma que el plan está', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
    act(() => useAppStore.setState({ currentQuiz: { config: { ...config, autodidacta: { programId: 7, tipo: 'diagnostico' } }, questions: [pregunta], currentIndex: 0, answers: [bien], startedAt: null } }))
    render(<ResultsScreen />)
    expect(document.body.textContent).toContain(RESULTADOS.autodidacta.diagnosticoGuardando.subtitulo)
    expect(document.body.textContent).not.toContain(RESULTADOS.autodidacta.diagnostico.titulo)
  })

  it('guardado, como siempre', async () => {
    mostrar(200)
    await waitFor(() => expect(titulo()).toBe(RESULTADOS.autodidacta.diagnostico.titulo))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
