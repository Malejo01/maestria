// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/materias', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(vi.fn(), { create: () => vi.fn() }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { FeedbackButton } from './feedback-button'
import { QuizOverlay } from './quiz-overlay'
import { useAppStore } from '@/lib/store'
import { armarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { CLAVE_ALGO_NO_ANDUVO } from '@/lib/algo-no-anduvo'
import { REPORTAR } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC1.6 · En cada estado de la capa del cuestionario hay exactamente un control para reportar, y al cerrarlo el foco no se pierde. */
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'x', options: ['0', '1'], correctAnswer: 1 } as Question
const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: true, topic: 't1', topicName: 'Fracciones', selectedAnswer: 1, correctAnswer: 1, options: ['0', '1'], explanation: '' } as unknown as Answer
const config = { subject: 'classroom-4', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, assignmentId: 12, classroomId: 4 } as QuizConfig

const controles = () => screen.queryAllByRole('button', { name: REPORTAR.abrir })
const flotante = () => document.querySelector<HTMLButtonElement>('[data-recorrido="reportar"]')
const enLaCapa = () => document.querySelector<HTMLButtonElement>('[data-capa-del-cuestionario] [data-reportar-en-el-cuestionario]')

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  window.scrollTo = vi.fn()
  window.localStorage.clear()
  window.localStorage.setItem(CLAVE_ALGO_NO_ANDUVO, '1')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => {
    useAppStore.getState().resetQuiz()
    useAppStore.setState({ activeView: 'dashboard' })
  })
})

const montar = () => render(<><QuizOverlay /><FeedbackButton /></>)
const cuestionario = (extra: Partial<QuizConfig> = {}) => act(() => useAppStore.getState().startQuiz({ ...config, ...extra }, [pregunta]))

const estados: [string, () => void][] = [
  ['cargando', () => act(() => useAppStore.getState().setActiveView('loading'))],
  ['cuestionario empezado', () => {
    const b = armarBorrador({ config, questions: [pregunta, { ...pregunta, id: 'q2' }], answers: [respuesta], currentIndex: 1, startedAt: '2026-12-26T10:00:00.000Z' }, { ahora: new Date() })!
    guardarBorrador(window.localStorage, 'alumno-1', b)
    act(() => useAppStore.getState().startQuiz(config, [pregunta, { ...pregunta, id: 'q2' }]))
  }],
  ['aviso de diagnóstico', () => cuestionario({ devolucion: 'al_final' })],
  ['preguntas', () => cuestionario()],
  ['resultados', () => act(() => useAppStore.setState({ activeView: 'results', currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: null } }))],
]

describe('EQC1.6 · un reporte empezado mientras baja la capa', () => {
  it.each(estados.filter(([n]) => n === 'preguntas' || n === 'resultados' || n === 'aviso de diagnóstico'))(
    'al montarse la capa (%s) no le saca el foco al texto, y el panel pasa a ser el diálogo de arriba',
    async (_, llegar) => {
      const { rerender } = render(<FeedbackButton />)
      fireEvent.click(flotante()!)
      const texto = (await screen.findByRole('dialog')).querySelector('textarea')!
      fireEvent.change(texto, { target: { value: 'la pregunta 2 está mal' } })
      act(() => texto.focus())
      llegar()
      await act(async () => rerender(<><FeedbackButton /><QuizOverlay /></>))
      const panel = screen.getAllByRole('dialog').find((d) => d.querySelector('textarea') === texto)!
      expect(document.activeElement).toBe(texto)
      expect(texto.value).toBe('la pregunta 2 está mal')
      expect(panel.getAttribute('aria-modal')).toBe('true')
      expect(document.querySelector('[data-capa-del-cuestionario]')!.hasAttribute('inert')).toBe(true)
      expect(texto.closest('[inert]')).toBeNull()
    },
  )
})

describe('EQC1.6 · un solo control de reporte en cada estado de la capa', () => {
  it.each(estados)('%s', (_nombre, preparar) => {
    preparar()
    montar()
    expect(controles()).toHaveLength(1)
    expect(controles()[0]).toBe(enLaCapa())
    expect(flotante()).toBeNull()
  })

  // EQD3.4: fijo arriba a la derecha, al bajar por los resultados quedaba sobre la tarjeta de la nota.
  it.each([['resultados', 'absolute', 'fixed'], ['cargando', 'fixed', 'absolute']])('en %s el control de la capa va %s', (estado, si, no) => {
    estados.find(([n]) => n === estado)![1]()
    montar()
    const clases = enLaCapa()!.className.split(' ')
    expect(clases).toContain(si)
    expect(clases).not.toContain(no)
  })

  it('sin la capa montada (todavía bajando) el flotante se ve, aunque la vista ya sea la del cuestionario', () => {
    cuestionario()
    render(<FeedbackButton />)
    expect(flotante()).not.toBeNull()
  })

  it('al cerrarse la capa el flotante vuelve', () => {
    cuestionario()
    montar()
    act(() => useAppStore.getState().setActiveView('dashboard'))
    expect(flotante()).not.toBeNull()
  })
})

describe('EQC1.6 · cerrar el reporte cuando el control que lo abrió ya no está', () => {
  const escape = () => act(() => void fireEvent.keyDown(document, { key: 'Escape' }))

  it('el foco va al control que haya ahora en la capa', () => {
    act(() => useAppStore.getState().setActiveView('loading'))
    montar()
    const primero = enLaCapa()!
    primero.focus()
    act(() => primero.click())
    cuestionario()
    expect(primero.isConnected).toBe(false)
    escape()
    expect(document.activeElement).toBe(enLaCapa())
  })

  it('y si no hay ninguno, a la capa', () => {
    act(() => useAppStore.getState().setActiveView('loading'))
    montar()
    const primero = enLaCapa()!
    act(() => primero.click())
    act(() => useAppStore.setState({ activeView: 'quiz' }))
    expect(enLaCapa()).toBeNull()
    escape()
    expect(document.activeElement).toBe(document.querySelector('[data-capa-del-cuestionario]'))
  })
})

describe('EQC1.6 · el rótulo del flotante que ya no se dibuja no se queda con Escape', () => {
  it('con el texto desplegado, al aparecer la capa Escape sigue de largo, y al volver el botón está achicado', () => {
    render(<><QuizOverlay /><FeedbackButton /></>)
    fireEvent.pointerEnter(flotante()!, { pointerType: 'mouse' })
    cuestionario()
    expect(fireEvent.keyDown(document.body, { key: 'Escape', cancelable: true })).toBe(true)
    act(() => useAppStore.getState().setActiveView('dashboard'))
    expect(flotante()!.textContent).toBe('')
  })
})

describe('EQC1.6 · sin el botón flotante no hace falta reservarle lugar', () => {
  it('ni en la pregunta ni en el subtítulo del resultado', () => {
    cuestionario()
    montar()
    expect(document.querySelector('main')!.className).not.toMatch(/4\.5rem|11rem/)
    act(() => useAppStore.setState({ activeView: 'results', currentQuiz: { config, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: null } }))
    expect(document.querySelector('header p')!.className).not.toContain('pr-[')
  })
})
