// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'

/** BV5c · El resultado de un cuestionario de «Me preparo solo»: el invitado del portal puede elegir otra materia; una cuenta no ve cambios. */
const signIn = vi.hoisted(() => vi.fn())
const confeti = vi.hoisted(() => Object.assign(vi.fn(), { create: (): unknown => confeti }))
vi.mock('canvas-confetti', () => ({ default: confeti }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }), signIn, getProviders: async () => ({ google: {} }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({ usePendientesDeGuardado: () => ({ cola: null, viewerId: null }) }))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { AUTODIDACTA, PANTALLA_DE_RESULTADOS, PORTAL_MATERIA } from '@/lib/textos'
import type { Answer, QuizConfig, Question } from '@/lib/types'

const pregunta: Question = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: 'Un entero.', options: ['0', '1', '2', '3'], correctAnswer: 1 }
const bien = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 1, correctAnswer: 1, isCorrect: true, questionText: pregunta.question, topic: 't1', topicName: 'Fracciones' } as unknown as Answer
const config = (autodidacta: object) =>
  ({ subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 1, autodidacta }) as unknown as QuizConfig

const mal = { ...bien, selectedAnswer: 2, isCorrect: false } as unknown as Answer

function montar(c: QuizConfig, respuesta: Answer = bien) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  act(() => {
    useAppStore.setState({ currentQuiz: { config: c, questions: [pregunta], currentIndex: 0, answers: [respuesta], startedAt: null } })
  })
  render(<ResultsScreen />)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

describe('BV5c · ResultsScreen en modo portal', () => {
  it('«Elegir otra materia» lleva a la portada del instituto y «Ver mi plan» pasa a «Volver a la materia»', () => {
    montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    expect(screen.getByRole('link', { name: PORTAL_MATERIA.elegirOtra }).getAttribute('href')).toBe('/i/instituto-demo')
    expect(screen.getByRole('link', { name: PORTAL_MATERIA.volverALaMateria }).getAttribute('href')).toBe('/autodidacta/7')
    expect(screen.queryByRole('link', { name: AUTODIDACTA.volverAMiPlan })).toBeNull()
  })

  it('EQG8 · primero cómo le fue y después el pedido de guardar con la cuenta', () => {
    montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    const resultado = document.querySelector('[data-resultado-practica]')!
    const cuenta = screen.getByRole('button', { name: /Google/ })
    expect(resultado.compareDocumentPosition(cuenta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('una cuenta no cambia: «Volver a mi plan» y sin «Elegir otra materia»', () => {
    montar(config({ programId: 7, tipo: 'practica' }))
    expect(screen.getByRole('link', { name: AUTODIDACTA.volverAMiPlan })).toBeTruthy()
    expect(screen.queryByRole('link', { name: PORTAL_MATERIA.elegirOtra })).toBeNull()
    expect(screen.queryByRole('link', { name: PORTAL_MATERIA.volverALaMateria })).toBeNull()
  })

  describe('BV10 · el resultado bajo y el botón de rehacer', () => {
    const portal = { programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }

    it('en modo portal, con menos de la mitad bien: «Vamos de a poco» y «Volver a hacer este cuestionario»', () => {
      montar(config(portal), mal)
      expect(screen.getByText(PORTAL_MATERIA.resultadoBajoTitulo)).toBeTruthy()
      expect(screen.getByText(PORTAL_MATERIA.resultadoBajoDetalle)).toBeTruthy()
      expect(screen.getByRole('button', { name: PORTAL_MATERIA.rehacerCuestionario })).toBeTruthy()
      expect(screen.queryByText(PANTALLA_DE_RESULTADOS.revanchaDeTodo)).toBeNull()
    })

    it('en modo portal, con todo bien, no cambia el tono', () => {
      montar(config(portal))
      expect(screen.queryByText(PORTAL_MATERIA.resultadoBajoTitulo)).toBeNull()
    })

    it('una cuenta con menos de la mitad bien no cambia: ni el título ni el botón', () => {
      montar(config({ programId: 7, tipo: 'practica' }), mal)
      expect(screen.queryByText(PORTAL_MATERIA.resultadoBajoTitulo)).toBeNull()
      expect(screen.getByRole('button', { name: PANTALLA_DE_RESULTADOS.revanchaDeTodo })).toBeTruthy()
      expect(screen.queryByRole('button', { name: PORTAL_MATERIA.rehacerCuestionario })).toBeNull()
    })
  })
})

describe('EQD2.5 · guardar con Google desde el resultado', () => {
  it('vuelve a la portada del instituto', async () => {
    montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    act(() => screen.getByRole('button', { name: PORTAL_MATERIA.guardarBoton }).click())
    // L19 (A) · El botón usa useEntrarConGoogle (EQC8.5): mira la red antes de ir a Google, así que la ida es asíncrona.
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: '/i/instituto-demo' }))
  })
})

describe('DC3.4 · el pie de resultados: áreas táctiles', () => {
  it('«Elegir otra materia» mide min-h-11 y va en una fila flex-wrap centrada con gap-x-6', () => {
    montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    const enlace = screen.getByRole('link', { name: PORTAL_MATERIA.elegirOtra })
    expect(enlace.className).toContain('min-h-11')
    const fila = enlace.closest('[data-pie-resultados]') as HTMLElement
    expect(fila.className).toContain('flex flex-wrap')
    expect(fila.className).toContain('justify-center')
    expect(fila.className).toContain('gap-x-6')
  })

  it('«Volver a intentar» mide min-h-11 y su fila es flex-wrap, centrada y con gap-x-6', () => {
    montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    const boton = screen.getByRole('button', { name: PANTALLA_DE_RESULTADOS.volverAIntentar })
    expect(boton.className).toContain('min-h-11')
    const fila = boton.closest('[data-pie-resultados]') as HTMLElement
    expect(fila.className).toContain('flex-wrap')
    expect(fila.className).toContain('justify-center')
    expect(fila.className).toContain('gap-x-6')
  })

  it('DD5: con «Volver a intentar», «Elegir otra materia» y «Volver a intentar» comparten el mismo contenedor flex y el segundo pierde flex-1', () => {
    montar(config({ programId: 7, tipo: 'practica', portal: { slug: 'instituto-demo', nombre: 'Instituto Demo' } }))
    const enlace = screen.getByRole('link', { name: PORTAL_MATERIA.elegirOtra })
    const boton = screen.getByRole('button', { name: PANTALLA_DE_RESULTADOS.volverAIntentar })
    const fila = boton.closest('[data-pie-resultados]') as HTMLElement
    expect(fila.contains(enlace)).toBe(true)
    expect(fila.className).toContain('gap-x-6')
    expect(fila.className).toContain('gap-y-1')
    expect(fila.className).toContain('items-center')
    expect(boton.className).not.toContain('flex-1')
    expect(boton.className).not.toContain('min-w-36')
  })
})
