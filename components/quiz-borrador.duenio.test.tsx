// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'

/** EQC6.3 · El borrador de una tarea se guarda, se lee y se descarta bajo el dueño que dio el servidor al abrirla. */
const m = vi.hoisted(() => ({ viewer: 'guest_beto' as string | null }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => m.viewer }))

import { useBorradorParaRetomar, useDescartarBorrador, useGuardarBorrador, useQuedaGuardado, useRetomar } from './quiz-borrador'
import { armarBorrador, cargarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { useAppStore } from '@/lib/store'
import type { Answer, Question, QuizConfig } from '@/lib/types'

const pregunta = (id: string) => ({ id, type: 'multiple_choice', topic: 't', topicName: 'T', question: `¿${id}?`, explanation: '', options: ['1', '2'] }) as unknown as Question
const preguntas = [pregunta('q1'), pregunta('q2')]
const respuesta = { questionId: 'q1', type: 'multiple_choice', selectedAnswer: 0, isCorrect: true, topic: 't', topicName: 'T', questionText: '¿q1?' } as unknown as Answer
const tarea = { subject: 'classroom-3', subjectName: 'Matemática', topics: [], mode: 'practico', questionCount: 2, assignmentId: 5, classroomId: 3 } as unknown as QuizConfig
const deAna: QuizConfig = { ...tarea, duenio: 'guest_ana' }

const poner = (config: QuizConfig, answers: Answer[]) =>
  act(() => {
    useAppStore.setState({ activeView: 'quiz', currentQuiz: { config, questions: preguntas, currentIndex: 0, answers, startedAt: new Date().toISOString() } })
  })
const leer = (viewer: string) => cargarBorrador(window.localStorage, viewer, 'tarea-5')
const sembrar = (viewer: string, config: QuizConfig) =>
  guardarBorrador(window.localStorage, viewer, armarBorrador({ config, questions: preguntas, answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!)

beforeEach(() => {
  m.viewer = 'guest_beto'
  window.localStorage.clear()
})
afterEach(() => {
  cleanup()
  act(() => useAppStore.getState().resetQuiz())
})

describe('EQC6.3 · la clave del borrador es la del dueño de la tarea', () => {
  it('se guarda bajo el dueño, no bajo quien la pestaña cree que es', () => {
    poner(deAna, [respuesta])
    renderHook(() => useGuardarBorrador())
    expect(leer('guest_ana')).not.toBeNull()
    expect(leer('guest_beto')).toBeNull()
  })

  it('«queda guardado» escribe en el mismo lugar', () => {
    poner(deAna, [respuesta])
    expect(renderHook(() => useQuedaGuardado(true)).result.current).toBe(true)
    expect(leer('guest_ana')).not.toBeNull()
    expect(leer('guest_beto')).toBeNull()
  })

  it('al retomar se busca ahí, y «Empezar de nuevo» lo borra de ahí', () => {
    sembrar('guest_ana', deAna)
    poner(deAna, [])
    const { result } = renderHook(() => ({ borrador: useBorradorParaRetomar().borrador, descartar: useDescartarBorrador() }))
    expect(result.current.borrador).not.toBeNull()
    act(() => result.current.descartar(result.current.borrador!))
    expect(leer('guest_ana')).toBeNull()
  })

  it.each([
    ['la tarea recién abierta trae el dueño', { ...tarea, duenio: 'guest_beto' } as QuizConfig],
    ['ni la tarea trae dueño', tarea],
  ])('un borrador anterior, sin `duenio`, se sigue encontrando (%s)', (_caso, config) => {
    sembrar('guest_beto', tarea)
    poner(config, [])
    expect(renderHook(() => useBorradorParaRetomar()).result.current.borrador).not.toBeNull()
  })
})

describe('EQC6.4 · retomar un borrador anterior', () => {
  const retomar = (abierta: QuizConfig) => {
    sembrar('guest_beto', tarea)
    poner(abierta, [])
    const { result } = renderHook(() => useRetomar())
    act(() => result.current(leer('guest_beto')!, preguntas))
    return useAppStore.getState().currentQuiz
  }

  it('no pierde el `duenio` de la tarea recién abierta', () => {
    const quedo = retomar({ ...tarea, duenio: 'guest_beto' })
    expect(quedo.answers).toHaveLength(1)
    expect(quedo.config?.duenio).toBe('guest_beto')
  })

  it('el de otra tarea que quedó abierta no se le pega', () => {
    expect(retomar({ ...tarea, assignmentId: 99, duenio: 'guest_ana' }).config?.duenio).toBeUndefined()
  })
})
