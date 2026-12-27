// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

/** EQD6.2 · La sesión vence en el medio: reintentar no puede andar, así que se ofrece volver a entrar. */
const quien = vi.hoisted(() => ({ estado: 'authenticated', id: 'alumna-1' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: quien.estado }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => quien.id }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { almacenDelNavegador, cargarBorrador } from '@/lib/borrador-cuestionario'
import { MOTOR_DEL_CUESTIONARIO as ME, SESION_VENCIDA } from '@/lib/textos'
import type { Question, QuizConfig } from '@/lib/types'

const opciones = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/4 + 1/4?', explanation: '', options: ['uno', 'dos'] } as unknown as Question
const corta = { id: 'q1', type: 'short_answer', topic: 't1', topicName: 'Fracciones', question: '¿Por qué hace falta un denominador común?', explanation: '', acceptedAnswers: ['porque las partes tienen que ser iguales'] } as unknown as Question
const tarea = { subject: 'classroom-4', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2, assignmentId: 12, classroomId: 4, correccionEnServidor: true } as QuizConfig
const practica = { ...tarea, assignmentId: undefined, correccionEnServidor: false } as QuizConfig
const assign = vi.fn()
const original = window.location

beforeEach(() => {
  quien.estado = 'authenticated'
  quien.id = 'alumna-1'
  assign.mockClear()
  Element.prototype.scrollIntoView = () => {}
  window.localStorage.clear()
  Object.defineProperty(window, 'location', { configurable: true, value: { pathname: '/aulas', search: '', origin: original.origin, href: original.href, assign } })
  vi.stubGlobal('fetch', vi.fn(async (url: string) => (/corregir|grade-short-answer/.test(String(url)) ? Response.json({ error: 'sesion_vencida' }, { status: 401 }) : new Response('{}'))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Object.defineProperty(window, 'location', { configurable: true, value: original })
  act(() => useAppStore.getState().resetQuiz())
})

async function verificar(config: QuizConfig, pregunta: Question) {
  act(() => useAppStore.getState().startQuiz(config, [pregunta, { ...pregunta, id: 'q2' }]))
  render(<QuizEngine />)
  if (pregunta.type === 'short_answer') {
    const campo = screen.getByRole('textbox') as HTMLTextAreaElement
    const { fireEvent } = await import('@testing-library/react')
    fireEvent.change(campo, { target: { value: 'para sumar pedazos del mismo tamaño' } })
  } else act(() => screen.getAllByRole('radio')[0].click())
  await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
  await screen.findByText(SESION_VENCIDA.respuestaAnotada, { exact: false })
}

const volver = () => screen.queryByRole('button', { name: SESION_VENCIDA.accion })
const reintentar = () => screen.queryByRole('button', { name: ME.reintentarCorreccion })

describe('EQD6.2 · sesión vencida dentro del cuestionario', () => {
  it('en una tarea: «Volver a entrar» a la misma ruta, con lo respondido ya guardado', async () => {
    await verificar(tarea, opciones)
    expect(reintentar()).toBeNull()
    act(() => volver()!.click())
    expect(assign).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Faulas')
    expect(cargarBorrador(almacenDelNavegador(), 'alumna-1', 'tarea-12')?.answers.map((a) => a.questionId)).toEqual(['q1'])
  })

  it('en una práctica vuelve a /practicar, que es donde se retoma', async () => {
    await verificar(practica, corta)
    expect(reintentar()).toBeNull()
    act(() => volver()!.click())
    expect(assign).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fpracticar')
    expect(cargarBorrador(almacenDelNavegador(), 'alumna-1', 'practica')?.answers).toHaveLength(1)
  })

  it('el invitado no tiene botón: el texto de su link', async () => {
    quien.estado = 'unauthenticated'
    quien.id = 'guest_ana'
    await verificar({ ...tarea, duenio: 'guest_ana' }, opciones)
    expect(screen.getByText(SESION_VENCIDA.detalleInvitado)).toBeTruthy()
    expect(volver()).toBeNull()
    expect(reintentar()).toBeNull()
  })

  it('si lo respondido no queda en el equipo, no se ofrece salir', async () => {
    const guardar = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, clave: string, valor: string) {
      if (clave.includes('tarea-12')) throw new Error('bloqueado')
      guardar.call(this, clave, valor)
    })
    await verificar(tarea, opciones)
    expect(volver()).toBeNull()
    expect(reintentar()).toBeTruthy()
  })
})
