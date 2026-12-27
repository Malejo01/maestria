// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))

import { QuizEngine } from './quiz-engine'
import { useAppStore } from '@/lib/store'
import { armarBorrador, cargarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { DIAGNOSTICO } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

/** EQC12.3 · Al abrir una tarea que cambió desde que se empezó, se dice por qué se arranca de nuevo. Datos ficticios. */
const AVISO = 'Tu docente cambió esta tarea desde que la empezaste: va desde la primera pregunta.'
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: '', options: ['cero', 'uno'], correctAnswer: 1 } as Question
const otra = { ...pregunta, id: 'q2', question: '¿Cuánto es 1/4 + 1/4?' } as Question
const tarea = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2, assignmentId: 12, classroomId: 4 } as QuizConfig
const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: true, topic: 't1', topicName: 'Fracciones', explanation: '', options: ['cero', 'uno'], selectedAnswer: 1, correctAnswer: 1 } as unknown as Answer

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const abrir = (config: QuizConfig = tarea, preguntas: Question[] = [pregunta, otra]) => {
  act(() => {
    useAppStore.getState().setActiveView('quiz')
    useAppStore.getState().startQuiz(config, preguntas)
  })
  return render(<QuizEngine />)
}
const dejarEmpezado = (config: QuizConfig = tarea, antes: Question[] = [pregunta, otra], extra: { answers?: Answer[]; hace?: number } = {}) => {
  const ahora = new Date(Date.now() - (extra.hace ?? 0))
  const borrador = armarBorrador({ config, questions: antes, answers: [respuesta], currentIndex: 1, startedAt: ahora.toISOString() }, { ahora })!
  guardarBorrador(window.localStorage, 'alumno-1', { ...borrador, ...(extra.answers ? { answers: extra.answers } : {}) })
}
const editada = { ...otra, question: '¿Cuánto es 1/3 + 1/3?' } as Question
const aviso = () => screen.findByText(AVISO)
const sinAviso = async () => {
  await act(async () => {
    await dejarPasar(200)
  })
  expect(screen.queryByText(AVISO)).toBeNull()
}

describe('EQC12.3 · la tarea cambió desde que la empezó', () => {
  it.each([
    ['con otra cantidad de preguntas', [pregunta, otra, { ...otra, id: 'q3' } as Question]],
    ['con la misma cantidad y otra pregunta', [pregunta, editada]],
  ])('lo dice %s, en una región que se anuncia y sin tomar el foco', async (_caso, antes) => {
    dejarEmpezado(tarea, antes)
    abrir()
    const texto = await aviso()
    expect(texto.getAttribute('role')).toBe('status')
    expect(texto.contains(document.activeElement)).toBe(false)
    expect(screen.getAllByText(AVISO)).toHaveLength(1)
  })

  it('se va al pasar de pregunta', async () => {
    dejarEmpezado(tarea, [pregunta, editada])
    abrir()
    await aviso()
    act(() => useAppStore.getState().nextQuestion())
    await sinAviso()
  })

  it('volver a abrir sin haber respondido lo sigue diciendo; después de responder, no', async () => {
    dejarEmpezado(tarea, [pregunta, editada])
    const primera = abrir()
    await aviso()
    primera.unmount()
    act(() => useAppStore.getState().resetQuiz())
    const segunda = abrir()
    await aviso()
    act(() => useAppStore.getState().answerQuestion(respuesta))
    segunda.unmount()
    window.localStorage.clear()
    act(() => useAppStore.getState().resetQuiz())
    abrir()
    await sinAviso()
  })

  it('en un diagnóstico va en la primera pregunta, no junto al aviso de entrada', async () => {
    const diagnostico: QuizConfig = { ...tarea, devolucion: 'al_final', correccionEnServidor: true }
    dejarEmpezado(diagnostico, [pregunta, editada])
    abrir(diagnostico)
    await sinAviso()
    act(() => screen.getByRole('button', { name: DIAGNOSTICO.alumno.empezar }).click())
    await aviso()
  })

  it.each([
    ['sin borrador', () => {}],
    ['con el mismo contenido', () => dejarEmpezado()],
    ['con un borrador viejo', () => dejarEmpezado(tarea, [pregunta, editada], { hace: 8 * 86_400_000 })],
    ['con un borrador sin respuestas', () => dejarEmpezado(tarea, [pregunta, editada], { answers: [] })],
    ['con la tarea que había vencido', () => dejarEmpezado({ ...tarea, dueAt: new Date(Date.now() - 1000).toISOString() }, [pregunta, editada])],
  ])('no aparece %s', async (_caso, preparar) => {
    preparar()
    abrir()
    await sinAviso()
  })

  it('no aparece en una práctica suelta', async () => {
    const suelta = { ...tarea, assignmentId: undefined, classroomId: undefined }
    dejarEmpezado(suelta, [pregunta, editada])
    abrir(suelta)
    await sinAviso()
    expect(cargarBorrador(window.localStorage, 'alumno-1', 'practica')).not.toBeNull()
  })
})
