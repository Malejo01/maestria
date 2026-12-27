// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'authenticated' }) }))
vi.mock('@/hooks/use-viewer-id', () => ({ useViewerId: () => 'alumno-1' }))

import { QuizEngine } from './quiz-engine'
import { BorradorDePractica } from './quiz-borrador'
import { useAppStore } from '@/lib/store'
import { armarBorrador, cargarBorrador, guardarBorrador } from '@/lib/borrador-cuestionario'
import { CUESTIONARIO_EMPEZADO, DIAGNOSTICO, SIMULACRO } from '@/lib/textos'
import type { Answer, Question, QuizConfig } from '@/lib/types'

/** EQC7.2 · «Retomar» y el aviso del diagnóstico tienen salida, y el aviso no promete un resultado que no va a mostrar. */
const pregunta = { id: 'q1', type: 'multiple_choice', topic: 't1', topicName: 'Fracciones', question: '¿Cuánto es 1/2 + 1/2?', explanation: '', options: ['cero', 'uno'], correctAnswer: 1 } as Question
const otra = { ...pregunta, id: 'q2', question: '¿Cuánto es 1/4 + 1/4?' } as Question
const tarea = { subject: 'mat', subjectName: 'Matemática', topics: [{ id: 't1', name: 'Fracciones' }], mode: 'practico', questionCount: 2, assignmentId: 12, classroomId: 4 } as QuizConfig
const diagnostico: QuizConfig = { ...tarea, devolucion: 'al_final', correccionEnServidor: true }
const delPlan = { ...diagnostico, assignmentId: undefined, classroomId: undefined, autodidacta: { programId: 3, tipo: 'diagnostico' } } as unknown as QuizConfig
const respuesta = { type: 'multiple_choice', questionId: 'q1', questionText: pregunta.question, isCorrect: true, topic: 't1', topicName: 'Fracciones', explanation: '', options: ['cero', 'uno'], selectedAnswer: 1, correctAnswer: 1 } as unknown as Answer

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  act(() => useAppStore.getState().resetQuiz())
})

const abrir = (config: QuizConfig) => {
  act(() => {
    useAppStore.getState().setActiveView('quiz')
    useAppStore.getState().startQuiz(config, [pregunta, otra])
  })
  render(<QuizEngine />)
}
const dejarEmpezado = (config: QuizConfig) => {
  const borrador = armarBorrador({ config, questions: [pregunta, otra], answers: [respuesta], currentIndex: 1, startedAt: new Date().toISOString() }, { ahora: new Date() })!
  guardarBorrador(window.localStorage, 'alumno-1', borrador)
  return borrador
}
const tocar = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }))

describe('EQC7.2 · salir de «Retomar» y del aviso', () => {
  it('en «Retomar» de una tarea: sale y el borrador queda como estaba', () => {
    const { id } = dejarEmpezado(tarea)
    const antes = cargarBorrador(window.localStorage, 'alumno-1', id)
    abrir(tarea)
    tocar(CUESTIONARIO_EMPEZADO.volverAMisTareas)
    expect(useAppStore.getState().activeView).toBe('dashboard')
    expect(cargarBorrador(window.localStorage, 'alumno-1', id)).toEqual(antes)
  })

  it('en el aviso del diagnóstico de la docente', () => {
    abrir(diagnostico)
    tocar(CUESTIONARIO_EMPEZADO.volverAMisTareas)
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })

  it('fuera de una tarea dice «Salir»', () => {
    abrir(delPlan)
    tocar(CUESTIONARIO_EMPEZADO.salir)
    expect(useAppStore.getState().activeView).toBe('dashboard')
  })

  it('en el del simulacro no hay botón de salir: ya se contó y no queda guardado', () => {
    abrir({ ...delPlan, limiteMinutos: 30 } as QuizConfig)
    expect(screen.getByRole('heading', { name: SIMULACRO.titulo })).toBeTruthy()
    expect(screen.queryByRole('button', { name: CUESTIONARIO_EMPEZADO.salir })).toBeNull()
  })

  it('en «Retomar» de /practicar no hay botón de salir', () => {
    dejarEmpezado({ ...tarea, assignmentId: undefined, classroomId: undefined })
    render(<BorradorDePractica />)
    expect(screen.getByRole('button', { name: CUESTIONARIO_EMPEZADO.seguir })).toBeTruthy()
    expect(screen.queryByRole('button', { name: new RegExp(`^(${CUESTIONARIO_EMPEZADO.salir}|${CUESTIONARIO_EMPEZADO.volverAMisTareas})$`) })).toBeNull()
  })
})

describe('EQC7.2 · lo que promete el aviso', () => {
  it('el de la docente no promete ver cómo te fue', () => {
    abrir(diagnostico)
    expect(screen.getByText('Esto es un diagnóstico: respondé lo que sepas, sin ayuda. No lleva nota.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('cómo te fue')
  })
  it('el de «Me preparo solo», que muestra el resultado al final, no cambia', () => {
    abrir(delPlan)
    expect(screen.getByText(DIAGNOSTICO.alumno.aviso)).toBeTruthy()
    expect(DIAGNOSTICO.alumno.aviso).toContain('Al final ves cómo te fue')
  })
})

describe('EQC7.3 · numérica mal: «Respuesta correcta» sale una sola vez', () => {
  it('queda el de abajo del campo, con su margen', async () => {
    const numerica = { id: 'n1', type: 'numeric', topic: 't1', topicName: 'T', question: '¿Cuánto mide?', explanation: 'Porque sí.', correctAnswer: 3.5, tolerance: 0.1 } as unknown as Question
    act(() => {
      useAppStore.getState().setActiveView('quiz')
      useAppStore.getState().startQuiz({ ...tarea, assignmentId: undefined, classroomId: undefined }, [numerica, otra])
    })
    render(<QuizEngine />)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '2,5' } })
    await act(async () => screen.getByRole('button', { name: 'Verificar' }).click())
    const texto = document.body.textContent ?? ''
    expect(texto.match(/Respuesta correcta/gi)).toHaveLength(1)
    expect(texto).toContain('0,1')
  })
})
