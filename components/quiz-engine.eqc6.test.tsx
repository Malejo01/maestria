// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'guest_ana' }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { ERRORES, ERRORES_API, PANTALLA_DE_ANTES } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

/** EQC6.1 · La tarea a medias de Ana en una pestaña vieja: el pedido dice de quién es, y el rechazo se lee. */
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/4 + 1/4?', explanation: '', options: ['uno', 'dos'] } as unknown as Question
const tarea = { subject: 'classroom-4', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2, assignmentId: 12, classroomId: 4, correccionEnServidor: true } as QuizConfig
let cuerpo: Record<string, unknown> = {}
let latidos: Record<string, unknown>[] = []

beforeEach(() => {
  latidos = []
  Element.prototype.scrollIntoView = () => {}
  window.localStorage.clear()
  window.sessionStorage.setItem('maestria:viewer-id', 'guest_ana')
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (String(url).includes('/en-vivo')) latidos.push(JSON.parse(init!.body as string))
    if (!String(url).includes('/corregir')) return new Response('{}')
    cuerpo = JSON.parse(init!.body as string)
    return Response.json({ error: ERRORES_API.entroOtraPersona, codigo: 'resultado_de_otra_cuenta' }, { status: 409 })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQC6.1 · verificar en la pantalla de otra persona', () => {
  it('manda de quién es el cuestionario y muestra la pantalla de otra persona (EQC7.3), no «sin conexión»', async () => {
    act(() => useAppStore.getState().startQuiz(tarea, [pregunta, { ...pregunta, id: 'q2' }]))
    render(<QuizEngine />)
    act(() => screen.getAllByRole('radio')[0].click())
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    expect(cuerpo.duenio).toBe('guest_ana')
    expect(screen.getByRole('heading', { name: PANTALLA_DE_ANTES.titulo })).toBeTruthy()
    expect(screen.queryByText(ERRORES.corregirSinConexion)).toBeNull()
  })
})

describe('EQC6.2 · el dueño lo dice el servidor', () => {
  it('manda el de la tarea (corregir y en vivo), aunque la pestaña ya crea que es otra persona', async () => {
    window.sessionStorage.setItem('maestria:viewer-id', 'guest_beto')
    act(() => useAppStore.getState().startQuiz({ ...tarea, duenio: 'guest_ana' }, [pregunta, { ...pregunta, id: 'q2' }]))
    render(<QuizEngine />)
    act(() => screen.getAllByRole('radio')[0].click())
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    expect(cuerpo.duenio).toBe('guest_ana')
    expect(latidos.map((l) => l.duenio)).toEqual(['guest_ana', 'guest_ana'])
  })
})
