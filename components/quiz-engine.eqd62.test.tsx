// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQD6.2 · La sesión vence en el medio: reintentar no puede andar, así que se ofrece volver a entrar. */
const quien = vi.hoisted(() => ({ estado: 'authenticated', id: 'alumna-1' }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: quien.estado }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => quien.id }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { almacenDelNavegador, cargarBorrador } from '@/lib/borrador-cuestionario'
import { CUESTIONARIO_EMPEZADO, MOTOR_DEL_CUESTIONARIO as ME, SESION_VENCIDA } from '@/lib/textos'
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
    fireEvent.change(campo, { target: { value: 'para sumar pedazos del mismo tamaño' } })
  } else act(() => screen.getAllByRole('radio')[0].click())
  await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
  await screen.findByText(/Tu sesión venció/)
}

const volver = () => screen.queryByRole('button', { name: SESION_VENCIDA.accion })
const reintentar = () => screen.queryByRole('button', { name: ME.reintentarCorreccion })

describe('EQD6.2 · sesión vencida dentro del cuestionario', () => {
  it('en una tarea: «Volver a entrar» a la misma ruta, con lo respondido ya guardado', async () => {
    await verificar(tarea, opciones)
    expect(reintentar()).toBeNull()
    act(() => volver()!.click())
    expect(assign).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Faulas')
    expect(cargarBorrador(almacenDelNavegador(), 'alumna-1', 'tarea-12')?.sinCorregir).toHaveProperty('q1')
  })

  it('en una práctica vuelve a /practicar, que es donde se retoma', async () => {
    await verificar(practica, corta)
    expect(reintentar()).toBeNull()
    act(() => volver()!.click())
    expect(assign).toHaveBeenCalledWith('/sign-in?callbackUrl=%2Fpracticar')
    expect(cargarBorrador(almacenDelNavegador(), 'alumna-1', 'practica')?.preguntas).toHaveLength(2)
  })

  it('el invitado no tiene botón: el texto de su link', async () => {
    quien.estado = 'unauthenticated'
    quien.id = 'guest_ana'
    await verificar({ ...tarea, duenio: 'guest_ana' }, opciones)
    expect(screen.getByText(SESION_VENCIDA.detalleInvitadoEnLaPregunta)).toBeTruthy()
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

/** Cierra la pantalla (como una recarga, sin tocar nada) y vuelve a abrir el mismo cuestionario. */
function recargar(config: QuizConfig, preguntas: Question[]) {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
  act(() => useAppStore.getState().startQuiz(config, preguntas))
  render(<QuizEngine />)
}
const escrito = () => (screen.getByRole('textbox') as HTMLTextAreaElement).value
const actual = () => useAppStore.getState().currentQuiz.questions[useAppStore.getState().currentQuiz.currentIndex].id

describe('EQD6.2 (revisión) · lo que no se corrigió no cuenta como respondido', () => {
  const dos = (p: Question) => [p, { ...p, id: 'q2' }]

  it('la única respondida, corta: al volver se retoma en esa, con lo escrito', async () => {
    const config = { ...tarea, correccionEnServidor: true }
    await verificar(config, corta)
    expect(screen.getByText(SESION_VENCIDA.volvesAEstaPregunta, { exact: false })).toBeTruthy()
    const guardado = cargarBorrador(almacenDelNavegador(), 'alumna-1', 'tarea-12')!
    expect(guardado.answers).toEqual([])
    recargar(config, dos(corta))
    expect(actual()).toBe('q1')
    expect(escrito()).toBe('para sumar pedazos del mismo tamaño')
    expect(useAppStore.getState().currentQuiz.answers).toEqual([])
    expect(screen.queryByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir })).toBeNull()
  })

  it('la última: se retoma en la última, con las anteriores respondidas', async () => {
    const preguntas = dos(corta)
    act(() => useAppStore.getState().startQuiz(tarea, preguntas))
    act(() => useAppStore.getState().answerQuestion({ type: 'short_answer', questionId: 'q1', questionText: '', isCorrect: true, topic: 't1', topicName: 'F', explanation: '' } as never))
    act(() => useAppStore.getState().nextQuestion())
    render(<QuizEngine />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'otra cosa' } })
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    expect(cargarBorrador(almacenDelNavegador(), 'alumna-1', 'tarea-12')!.answers.map((a) => a.questionId)).toEqual(['q1'])
    recargar(tarea, preguntas)
    act(() => screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir }).click())
    expect(actual()).toBe('q2')
    expect(escrito()).toBe('otra cosa')
  })

  it('si sigue adelante y vuelve después, también se retoma en la que no se corrigió', async () => {
    await verificar(tarea, corta)
    await act(async () => screen.getByRole('button', { name: /Siguiente/ }).click())
    recargar(tarea, dos(corta))
    expect(actual()).toBe('q1')
  })

  it('el invitado: se retoma en esa', async () => {
    quien.estado = 'unauthenticated'
    quien.id = 'guest_ana'
    const config = { ...tarea, duenio: 'guest_ana' }
    await verificar(config, corta)
    expect(cargarBorrador(almacenDelNavegador(), 'guest_ana', 'tarea-12')!.answers).toEqual([])
    recargar(config, dos(corta))
    expect(actual()).toBe('q1')
    expect(escrito()).toBe('para sumar pedazos del mismo tamaño')
  })

  it('invitado en práctica suelta: nada queda guardado, así que no se promete ni se ofrece reintentar', async () => {
    quien.estado = 'unauthenticated'
    quien.id = 'guest_ana'
    await verificar(practica, corta)
    expect(screen.getByText(SESION_VENCIDA.practicaSinGuardarInvitado)).toBeTruthy()
    expect(reintentar()).toBeNull()
    expect(volver()).toBeNull()
    expect(screen.queryByText(/(?<!no )queda (anotada|en este equipo|guardad)/)).toBeNull()
  })

  it('cuenta ya marcada sin sesión, en práctica: «Volver a entrar»', async () => {
    quien.estado = 'unauthenticated'
    await verificar(practica, corta)
    expect(volver()).toBeTruthy()
    expect(reintentar()).toBeNull()
  })
})

const corregida = { ...corta, explanation: 'Los pedazos tienen que medir lo mismo.' } as Question

describe('EQD6.2 (revisión 2)', () => {
  it('el invitado con una opción marcada: la va a responder de nuevo, sin decir que queda anotada', async () => {
    quien.estado = 'unauthenticated'
    quien.id = 'guest_ana'
    await verificar({ ...tarea, duenio: 'guest_ana' }, opciones)
    expect(screen.getByText(SESION_VENCIDA.vasAResponderDeNuevo, { exact: false })).toBeTruthy()
    expect(screen.queryByText(/anotada|Lo que respondiste/)).toBeNull()
  })

  it('con ninguna respondida se retoma directo, sin preguntar', async () => {
    await verificar(tarea, corta)
    recargar(tarea, [corta, { ...corta, id: 'q2' }])
    expect(screen.queryByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir })).toBeNull()
    expect(actual()).toBe('q1')
    expect(escrito()).toBe('para sumar pedazos del mismo tamaño')
  })

  it('«Siguiente» queda secundaria y avisa antes que la respuesta quedaría sin calificar', async () => {
    await verificar(tarea, corta)
    const siguiente = screen.getByRole('button', { name: ME.siguiente })
    expect(siguiente.className).toContain('border')
    expect(siguiente.className).not.toContain('bg-primary')
    expect(siguiente.className).not.toContain('bg-[var(--algebra)]')
    expect(volver()!.className).toContain('bg-primary')
    expect(screen.getByText(SESION_VENCIDA.siSeguisSinCalificar)).toBeTruthy()
  })

  it('con una opción marcada no se avisa: al entregar se corrige', async () => {
    await verificar(tarea, opciones)
    expect(screen.queryByText(SESION_VENCIDA.siSeguisSinCalificar)).toBeNull()
  })

  it('en práctica no se muestra la explicación de la que se vuelve a preguntar', async () => {
    await verificar(practica, corregida)
    expect(screen.queryByText(/medir lo mismo/)).toBeNull()
  })

  it('una tarea sin dónde guardar no habla de «practicar»', async () => {
    quien.estado = 'unauthenticated'
    quien.id = 'guest_ana'
    const guardar = Storage.prototype.setItem
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, clave: string, valor: string) {
      if (clave.includes('tarea-12')) throw new Error('bloqueado')
      guardar.call(this, clave, valor)
    })
    await verificar({ ...tarea, duenio: 'guest_ana' }, corta)
    expect(screen.getByText(SESION_VENCIDA.tareaSinGuardarInvitado)).toBeTruthy()
    expect(screen.queryByText(/seguir practicando/)).toBeNull()
  })
})
