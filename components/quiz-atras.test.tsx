// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const sesion = vi.hoisted(() => ({ data: null as null | { user: { role: string } } }))
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: sesion.data, status: 'unauthenticated' }), signIn: vi.fn(), getProviders: vi.fn(async () => ({ google: { id: 'google' } })) }))
vi.mock('next/navigation', () => ({ usePathname: () => '/materias', useRouter: () => nav }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { FeedbackButton } from './feedback-button'
import { QuizOverlay } from './quiz-overlay'
import { signIn } from 'next-auth/react'
import { useAppStore } from '@/lib/store'
import { olvidarEnvios } from '@/lib/envio-autodidacta'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { CLAVE_ALGO_NO_ANDUVO } from '@/lib/algo-no-anduvo'
import { ATAJOS, DIAGNOSTICO, GUARDADO_DEL_RESULTADO, PANTALLA_DE_RESULTADOS as PR, PORTAL_MATERIA, REPORTAR, REPORTAR_PANEL } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

/** EQC5.1 · Qué hace «atrás» en cada estado de la capa del cuestionario (la tabla de docs/tandas/tanda-eqc5-2026-12-26.md). */
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'x', options: ['cero', 'uno'], correctAnswer: 1 } as Question
const otra = { ...pregunta, id: 'q2' } as Question
const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: true, topic: 't1', topicName: 'Fracciones', selectedAnswer: 1, correctAnswer: 1, options: ['cero', 'uno'], explanation: '' } as unknown as Answer
const config = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2 } as QuizConfig

const pausa = () => act(async () => void (await dejarPasar(80)))
const atras = async () => {
  act(() => window.history.back())
  await pausa()
}
const vista = () => useAppStore.getState().activeView
const enLaPantalla = () => window.location.pathname

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  window.localStorage.clear()
  window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
  window.history.pushState({ n: 'antes' }, '', '/antes')
  window.history.pushState({ n: 'abajo', __NA: true }, '', '/abajo')
})
afterEach(async () => {
  cleanup()
  await pausa()
  vi.unstubAllGlobals()
  nav.push.mockReset()
  sesion.data = null
  act(() => {
    useAppStore.getState().resetQuiz()
    useAppStore.setState({ activeView: 'dashboard' })
  })
})

async function abrir(estado: () => void) {
  render(<><QuizOverlay /><FeedbackButton /></>)
  act(estado)
  await pausa()
}
const preguntas = (extra: Partial<QuizConfig> = {}) => () => useAppStore.getState().startQuiz({ ...config, ...extra }, [pregunta, otra])
const resultados = (extra: Partial<QuizConfig> = {}) => () =>
  useAppStore.setState({ activeView: 'results', currentQuiz: { config: { ...config, ...extra }, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: null } })
/** Sale de los resultados y deja el historial como antes: el próximo «atrás» vuelve de verdad. */
async function quedoComoAntes() {
  await pausa()
  expect(enLaPantalla()).toBe('/abajo')
  await atras()
  expect(enLaPantalla()).toBe('/antes')
}

describe('EQC5.1 · en las preguntas', () => {
  it('abre el mismo «¿Salís?» que la X; el segundo «atrás» lo cierra y el siguiente vuelve a preguntar', async () => {
    await abrir(preguntas())
    fireEvent.click(screen.getAllByRole('radio')[1])
    await atras()
    expect(screen.getByRole('dialog', { name: ATAJOS.salir.titulo })).toBeTruthy()
    await atras()
    expect(screen.queryByRole('dialog', { name: ATAJOS.salir.titulo })).toBeNull()
    expect(vista()).toBe('quiz')
    expect(screen.getAllByRole('radio')[1].getAttribute('aria-checked')).toBe('true')
    await atras()
    expect(screen.getByRole('dialog', { name: ATAJOS.salir.titulo })).toBeTruthy()
    expect(enLaPantalla()).toBe('/abajo')
  })

  it('salir por el diálogo saca la entrada: después «atrás» va a la pantalla anterior', async () => {
    await abrir(preguntas())
    await atras()
    fireEvent.click(screen.getByRole('button', { name: ATAJOS.salir.confirmar }))
    await pausa()
    expect(vista()).toBe('dashboard')
    await quedoComoAntes()
  })

  it('con el panel de reporte abierto, cierra el panel y nada más', async () => {
    await abrir(preguntas())
    fireEvent.click(screen.getByRole('button', { name: REPORTAR.abrir }))
    expect(await screen.findByRole('dialog', { name: REPORTAR_PANEL.titulo })).toBeTruthy()
    await atras()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: REPORTAR_PANEL.titulo })).toBeNull())
    expect(screen.queryByRole('dialog', { name: ATAJOS.salir.titulo })).toBeNull()
    expect(vista()).toBe('quiz')
  })
})

describe('EQC5.1 · retomar, aviso del diagnóstico y cargando', () => {
  it('con un cuestionario empezado, sale y el borrador queda', async () => {
    const tarea = { ...config, assignmentId: 12, classroomId: 4 }
    const b = armarBorrador({ config: tarea, questions: [pregunta, otra], answers: [respuesta], currentIndex: 1, startedAt: '2026-12-26T10:00:00.000Z' }, { ahora: new Date() })!
    guardarBorrador(window.localStorage, 'alumno-1', b)
    await abrir(preguntas(tarea))
    await atras()
    expect(vista()).toBe('dashboard')
    expect(window.localStorage.getItem(`maestria:borrador:alumno-1:${b.id}`)).not.toBeNull()
    await quedoComoAntes()
  })

  it('en el aviso del diagnóstico, sale', async () => {
    await abrir(preguntas({ devolucion: 'al_final' }))
    expect(screen.getByRole('button', { name: DIAGNOSTICO.alumno.empezar })).toBeTruthy()
    await atras()
    expect(vista()).toBe('dashboard')
    await quedoComoAntes()
  })

  it('cargando no sale, las veces que sea', async () => {
    await abrir(() => useAppStore.getState().setActiveView('loading'))
    await atras()
    await atras()
    expect(vista()).toBe('loading')
    expect(enLaPantalla()).toBe('/abajo')
  })
})

describe('EQC5.1 · en los resultados', () => {
  const portal = { programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } } as QuizConfig['autodidacta']

  it('cierra como «Continuar» y no deja un «atrás» de más', async () => {
    await abrir(resultados())
    await atras()
    await waitFor(() => expect(vista()).toBe('dashboard'))
    await quedoComoAntes()
  })

  it('«Elegir otra materia» saca la entrada antes de navegar', async () => {
    let dondeEstaba: unknown
    nav.push.mockImplementation(() => void (dondeEstaba = window.history.state))
    await abrir(resultados({ autodidacta: portal }))
    fireEvent.click(screen.getByRole('link', { name: PORTAL_MATERIA.elegirOtra }))
    await pausa()
    expect(nav.push).toHaveBeenCalledWith('/i/instituto-demo')
    expect(dondeEstaba).toEqual({ n: 'abajo', __NA: true })
  })

  it('«Volver a la materia» saca la entrada antes de navegar', async () => {
    let dondeEstaba: unknown
    await abrir(resultados({ autodidacta: portal }))
    const assign = vi.fn(() => void (dondeEstaba = window.history.state))
    vi.stubGlobal('location', { assign, href: 'http://localhost/abajo' })
    fireEvent.click(screen.getByRole('link', { name: PORTAL_MATERIA.volverALaMateria }))
    await pausa()
    vi.unstubAllGlobals()
    expect(assign).toHaveBeenCalled()
    expect(dondeEstaba).toEqual({ n: 'abajo', __NA: true })
  })

  it('«Historial» saca la entrada antes de navegar', async () => {
    let dondeEstaba: unknown
    nav.push.mockImplementation(() => void (dondeEstaba = window.history.state))
    sesion.data = { user: { role: 'ALUMNO' } }
    await abrir(resultados())
    fireEvent.click(screen.getByRole('button', { name: PR.historial }))
    await pausa()
    expect(nav.push).toHaveBeenCalledWith('/history')
    expect(dondeEstaba).toEqual({ n: 'abajo', __NA: true })
  })
})

describe('EQC5.1 · revisión: en los resultados de «Me preparo solo», «atrás» es «Volver a mi plan»', () => {
  const autodidacta = { programId: 7, tipo: 'practica' } as QuizConfig['autodidacta']
  const assign = vi.fn()
  afterEach(() => olvidarEnvios())

  /** El envío al plan queda en la mano del test. */
  async function terminar() {
    let contestar!: (r: Response) => void
    vi.stubGlobal('fetch', vi.fn((url: string) => (String(url).includes('/resultados') ? new Promise<Response>((r) => void (contestar = r)) : Promise.resolve(new Response('{}')))))
    render(<QuizOverlay />)
    act(() => useAppStore.setState({ activeView: 'results', currentQuiz: { config: { ...config, autodidacta }, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: '2026-12-26T10:00:00.000Z' } }))
    await pausa()
    assign.mockReset()
    vi.stubGlobal('location', { assign, href: window.location.href })
    return (status: number) => act(async () => contestar(new Response('{}', { status })))
  }

  it('espera a que el resultado llegue al plan y recién ahí va', async () => {
    const contestar = await terminar()
    await atras()
    await atras()
    expect(vista()).toBe('results')
    expect(assign).not.toHaveBeenCalled()
    await contestar(200)
    await pausa()
    expect(assign).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledWith('/autodidacta/7')
    expect(vista()).toBe('dashboard')
  })

  it('si el envío falló no cierra: queda «Reintentar» a la vista, con el foco', async () => {
    const contestar = await terminar()
    await contestar(500)
    await atras()
    expect(assign).not.toHaveBeenCalled()
    expect(vista()).toBe('results')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: GUARDADO_DEL_RESULTADO.reintentar }))
  })

  it('EQC1.14 · con una red que no contesta ni falla, a los 5 s sale igual', async () => {
    await terminar()
    // El reloj es el de verdad (jsdom mueve el historial con él); solo el tope de 5 s se guarda y lo dispara la prueba.
    const reloj = globalThis.setTimeout
    const topes: (() => void)[] = []
    vi.stubGlobal('setTimeout', ((f: () => void, ms?: number) => (ms === 5000 ? (topes.push(f), 0) : reloj(f, ms))) as unknown as typeof setTimeout)
    await atras()
    expect(assign).not.toHaveBeenCalled()
    expect(topes.length).toBeGreaterThan(0)
    await act(async () => topes.forEach((vencer) => vencer()))
    await pausa()
    expect(assign).toHaveBeenCalledWith('/autodidacta/7')
  })

  it('el fallo sin reintento no retiene: va al plan', async () => {
    const contestar = await terminar()
    await contestar(400)
    await atras()
    await pausa()
    expect(assign).toHaveBeenCalledWith('/autodidacta/7')
  })
})

describe('EQC5.1 · revisión: entrar con Google desde los resultados', () => {
  it('suelta la entrada de la capa antes de irse', async () => {
    let dondeEstaba: unknown
    vi.mocked(signIn).mockImplementation(async () => void (await new Promise((r) => setTimeout(r, 40)), (dondeEstaba = window.history.state)) as never)
    const portal = { programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } } as QuizConfig['autodidacta']
    await abrir(resultados({ autodidacta: portal }))
    fireEvent.click(screen.getByRole('button', { name: PORTAL_MATERIA.guardarBoton }))
    await pausa()
    expect(dondeEstaba).toEqual({ n: 'abajo', __NA: true })
  })
})

