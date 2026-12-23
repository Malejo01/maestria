// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

/** CD5 y CD6 · El resultado de «Me preparo solo»: un solo primario, el corte explicado y el aviso del invitado. */
const sesion = vi.hoisted(() => ({ valor: { data: null as unknown, status: 'unauthenticated' } }))
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => sesion.valor, signIn: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { AUTODIDACTA, ESPERANDO, PORTAL_MATERIA, PORTAL_MATERIA as PM, PANTALLA_DE_RESULTADOS } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: `Pregunta ${id}`, explanation: 'x', options: ['0', '1'], correctAnswer: 1 }) as Question
const resp = (id: string): Answer => ({ questionId: id, type: 'multiple_choice', selectedAnswer: 0, correctAnswer: 1, isCorrect: false, questionText: id, topic: 't1', topicName: 'Fracciones' }) as unknown as Answer
const config = (autodidacta: object) =>
  ({ subject: 'autodidacta-7', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 10, autodidacta }) as unknown as QuizConfig

function montar(c: QuizConfig, estado: 'autenticado' | 'invitado' = 'invitado') {
  sesion.valor = estado === 'invitado' ? { data: null, status: 'unauthenticated' } : { data: { user: { role: 'ALUMNO', id: 'u1' } }, status: 'authenticated' }
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  act(() => {
    useAppStore.setState({ currentQuiz: { config: c, questions: [q('a'), q('b')], currentIndex: 1, answers: [resp('a'), resp('b')], startedAt: null } })
  })
  render(<ResultsScreen />)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const barra = () => document.querySelector('[data-quiz-action-bar]') as HTMLElement

describe('CD5 · el resultado con un solo primario', () => {
  const portal = { programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }

  it('el invitado no ve «Volver a mi plan»; «Volver a la materia» es el único botón y «Elegir otra materia» y la revancha son enlaces', () => {
    montar(config(portal))
    expect(screen.queryByRole('link', { name: AUTODIDACTA.volverAMiPlan })).toBeNull()
    expect(screen.getByRole('link', { name: PM.volverALaMateria })).toBeTruthy()
    const otra = screen.getByRole('link', { name: PM.elegirOtra })
    expect(otra.className).toContain('underline')
    expect(otra.className).not.toContain('border-2')
    const revancha = screen.getByRole('button', { name: new RegExp(PM.rehacerCuestionario) })
    expect(revancha.className).toContain('underline')
    expect(revancha.className).not.toContain('bg-accion')
  })

  it('una cuenta: «Volver a mi plan» es el primario y «Volver a intentar» (si pasó) es un enlace', () => {
    montar(config({ programId: 7, tipo: 'practica' }), 'autenticado')
    expect(screen.getByRole('link', { name: AUTODIDACTA.volverAMiPlan })).toBeTruthy()
    const botones = Array.from(barra().querySelectorAll('button, a'))
    expect(botones.filter((b) => b.className.includes('border-2')).length).toBe(0)
  })

  it('una cuenta con la práctica aprobada: «Volver a intentar» es un enlace, no un botón con borde', () => {
    act(() => {
      useAppStore.setState({ currentQuiz: { config: config({ programId: 7, tipo: 'practica' }), questions: [q('a')], currentIndex: 0, answers: [{ ...resp('a'), selectedAnswer: 1, isCorrect: true } as Answer], startedAt: null } })
    })
    sesion.valor = { data: { user: { role: 'ALUMNO', id: 'u1' } }, status: 'authenticated' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<ResultsScreen />)
    const otra = screen.getByRole('button', { name: PANTALLA_DE_RESULTADOS.volverAIntentar })
    expect(otra.className).toContain('underline')
    expect(otra.className).not.toContain('border-2')
  })
})

describe('CD5 · el stream cortado', () => {
  it('2 de 10: «Llegaron 2 de 10 preguntas: el resultado es sobre esas 2.»', () => {
    const c = config({ programId: 7, tipo: 'practica' })
    act(() => {
      useAppStore.getState().startQuiz(c, [q('a')], { totalEsperado: 10 })
      useAppStore.getState().agregarPreguntas(c, [q('b')])
      useAppStore.getState().ajustarTotal(c)
      useAppStore.setState({ currentQuiz: { ...useAppStore.getState().currentQuiz, answers: [resp('a'), resp('b')] } })
    })
    sesion.valor = { data: { user: { role: 'ALUMNO', id: 'u1' } }, status: 'authenticated' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<ResultsScreen />)
    expect(document.querySelector('[data-llegaron-de]')?.textContent).toBe(ESPERANDO.llegaronDeTotalResultado(2, 10))
    expect(document.querySelector('[data-llegaron-de]')?.textContent).toBe('Llegaron 2 de 10 preguntas: el resultado es sobre esas 2.')
  })

  it('si llegaron todas, o no vino por stream, no hay nota', () => {
    montar(config({ programId: 7, tipo: 'practica' }), 'autenticado')
    expect(document.querySelector('[data-llegaron-de]')).toBeNull()
    cleanup()
    const c = config({ programId: 7, tipo: 'practica' })
    act(() => {
      useAppStore.getState().startQuiz(c, [q('a'), q('b')], { totalEsperado: 2 })
      useAppStore.getState().ajustarTotal(c)
      useAppStore.setState({ currentQuiz: { ...useAppStore.getState().currentQuiz, answers: [resp('a'), resp('b')] } })
    })
    render(<ResultsScreen />)
    expect(document.querySelector('[data-llegaron-de]')).toBeNull()
  })
})

describe('CD5 · un solo criterio de «pedidas»', () => {
  it('una tarea de /aula (sin «Me preparo solo») no dice «Llegaron N de M»', () => {
    const c = { subject: 'mat', subjectName: 'M', topics: [{ id: 't1', name: 'F' }], mode: 'practico', questionCount: 10 } as unknown as QuizConfig
    act(() => {
      useAppStore.getState().startQuiz(c, [q('a')], { totalEsperado: 10 })
      useAppStore.getState().ajustarTotal(c)
      useAppStore.setState({ currentQuiz: { ...useAppStore.getState().currentQuiz, answers: [resp('a')] } })
    })
    sesion.valor = { data: { user: { role: 'ALUMNO', id: 'u1' } }, status: 'authenticated' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<ResultsScreen />)
    expect(document.querySelector('[data-llegaron-de]')).toBeNull()
  })

  it('un borrador retomado a mitad del stream también dice «Llegaron N de M»', () => {
    const c = config({ programId: 7, tipo: 'practica' })
    act(() => {
      useAppStore.getState().retomarQuiz({ config: c, questions: [q('a'), q('b')], answers: [resp('a'), resp('b')], currentIndex: 1, startedAt: null, retomadoDe: 10 })
    })
    sesion.valor = { data: { user: { role: 'ALUMNO', id: 'u1' } }, status: 'authenticated' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<ResultsScreen />)
    expect(document.querySelector('[data-llegaron-de]')?.textContent).toBe('Llegaron 2 de 10 preguntas: el resultado es sobre esas 2.')
  })
})

describe('CD6 · el invitado sabe que su avance vive en el navegador', () => {
  const portal = { programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }

  it('el invitado ve el aviso y «Guardar con Google»', () => {
    montar(config(portal))
    expect(screen.getByText(PORTAL_MATERIA.avanceSoloEnElNavegador)).toBeTruthy()
    expect(screen.getByRole('button', { name: PORTAL_MATERIA.guardarBoton })).toBeTruthy()
  })

  it('una cuenta no lo ve', () => {
    montar(config({ programId: 7, tipo: 'practica' }), 'autenticado')
    expect(screen.queryByText(PORTAL_MATERIA.avanceSoloEnElNavegador)).toBeNull()
    expect(screen.queryByRole('button', { name: PORTAL_MATERIA.guardarBoton })).toBeNull()
  })
})
