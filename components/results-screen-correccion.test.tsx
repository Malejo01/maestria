// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

/** EQC1.10 · Los resultados de una tarea dicen lo que guardó el servidor cuando llega su corrección. */
const m = vi.hoisted(() => ({ estado: undefined as unknown, lanzar: vi.fn(), crear: vi.fn() }))
vi.mock('canvas-confetti', () => ({ default: Object.assign(m.lanzar, { create: m.crear }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('@/hooks/use-pendientes-de-guardado', () => ({
  usePendientesDeGuardado: () => ({ cola: { estado: () => m.estado, encolar: () => true, suscribir: () => () => {}, reintentarTodos: () => {} }, viewerId: 'guest_ana' }),
}))
vi.mock('@/components/alumno/practica-extra', () => ({ PracticaExtra: () => null }))

import { ResultsScreen } from './results-screen'
import { useAppStore } from '@/lib/store'
import { enviarPendiente } from '@/lib/guardado-pendiente'
import type { Answer, CorreccionDelServidor, Question, QuizConfig } from '@/lib/types'

const q = (id: string): Question => ({ id, type: 'multiple_choice', topic: 't1', topicName: 'T', question: `Pregunta ${id}`, explanation: '', options: ['uno', 'dos'] }) as unknown as Question
/** Como queda en el navegador una respuesta de tarea: sin la clave si «Verificar» no tuvo red. */
const respuesta = (id: string, sinRed: boolean) =>
  ({ questionId: id, type: 'multiple_choice', options: ['uno', 'dos'], selectedAnswer: 1, correctAnswer: sinRed ? undefined : 1, isCorrect: !sinRed, ...(sinRed ? { gradingStatus: 'ungraded' } : {}), questionText: `Pregunta ${id}`, topic: 't1', topicName: 'T', explanation: '' }) as unknown as Answer

const respuestas = [respuesta('a', false), respuesta('b', true), respuesta('c', true)]
const CORRECCION: CorreccionDelServidor = { nota: 6.67, correctas: 2, total: 3, sinCalificar: 0, preguntas: { b: 'bien', c: 'mal' } }

function dibujar(lista = respuestas) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
  const config = { subject: 's', subjectName: 'Mate', topics: [{ id: 't1', name: 'T' }], mode: 'practico', questionCount: lista.length, assignmentId: 3 } as unknown as QuizConfig
  act(() => useAppStore.setState({ currentQuiz: { config, questions: lista.map((r) => q(r.questionId)), currentIndex: 0, answers: lista, startedAt: null } }))
  return render(<ResultsScreen />)
}
const llega = (ver: ReturnType<typeof dibujar>, correccion?: CorreccionDelServidor) => {
  m.estado = { tipo: 'guardado', quizAttemptId: 1, ...(correccion ? { correccion } : {}) }
  act(() => useAppStore.setState((s) => ({ currentQuiz: { ...s.currentQuiz } })))
  ver.rerender(<ResultsScreen key="misma" />)
}
const aviso = () => document.querySelector('[data-resultado-actualizado]')?.textContent ?? ''

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  m.estado = undefined
  m.lanzar.mockClear()
  m.crear.mockClear()
  act(() => useAppStore.getState().resetQuiz())
})

describe('ResultsScreen · EQC1.10', () => {
  it('sin guardar (sin red) queda lo de hoy', () => {
    m.estado = { tipo: 'sin-conexion' }
    dibujar()
    expect(screen.getByText('Por ahora: 1 de 1 bien en lo corregido; faltan 2 que corrige tu docente')).toBeTruthy()
    expect(aviso()).toBe('')
  })

  it('con la corrección: nota, encabezado y contadores del servidor, y se avisa una vez', () => {
    m.estado = { tipo: 'guardado', quizAttemptId: 1, correccion: CORRECCION }
    dibujar()
    expect(screen.getByText('6,7')).toBeTruthy()
    expect(screen.getByText('2 de 3 correctas')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/Por ahora|que corrige tu docente|espera/i)
    expect(screen.getByRole('button', { name: /2\s*correctas/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /1\s*incorrectas/i })).toBeTruthy()
    expect(document.querySelectorAll('[data-resultado-actualizado]')).toHaveLength(1)
    expect(aviso()).toContain('6,7 de 10')
    expect(document.querySelector('[data-resultado-actualizado]')!.getAttribute('role')).toBe('status')
  })

  it('las tarjetas de esas preguntas no muestran una respuesta correcta que el navegador no tiene', () => {
    m.estado = { tipo: 'guardado', correccion: CORRECCION }
    dibujar()
    fireEvent.click(screen.getByRole('button', { name: /incorrectas/i }))
    expect(screen.getByText('Pregunta c')).toBeTruthy()
    expect(document.body.textContent).toContain('B) dos')
    expect(document.body.textContent).not.toMatch(/Correcta:|undefined|NaN/)
    expect(screen.queryByRole('button', { name: /error/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /correctas/i, expanded: false }))
    expect(screen.getByText('Pregunta b')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/undefined|NaN/)
  })

  it('llega después de dibujar y la nota pasa a aprobada: no se festeja de nuevo', async () => {
    const tres = [respuesta('a', false), respuesta('b', true)]
    const ver = dibujar(tres)
    llega(ver, { nota: 10, correctas: 2, total: 2, sinCalificar: 0, preguntas: { b: 'bien' } })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30))
    })
    expect(screen.getByText('2 de 2 correctas')).toBeTruthy()
    expect(m.crear).not.toHaveBeenCalled()
    expect(m.lanzar).not.toHaveBeenCalled()
  })

  it('si no cambia nada, no se anuncia', () => {
    m.estado = { tipo: 'guardado', correccion: { nota: 10, correctas: 1, total: 1, sinCalificar: 0, preguntas: {} } }
    dibujar([respuesta('a', false)])
    expect(aviso()).toBe('')
  })
})

describe('EQC1.10 · la corrección viaja por la cola de guardado', () => {
  const pendiente = { clientAttemptId: 'x', cuerpo: {}, creadoEl: '' }
  it('enviarPendiente la lee de la respuesta', async () => {
    const r = await enviarPendiente(async () => new Response(JSON.stringify({ quizAttemptId: 5, correccion: CORRECCION })), pendiente)
    expect(r).toEqual({ tipo: 'guardado', quizAttemptId: 5, correccion: CORRECCION })
  })
  it('una respuesta sin ella, o mal formada, queda como siempre', async () => {
    const r = await enviarPendiente(async () => new Response(JSON.stringify({ quizAttemptId: 5, correccion: { nota: 'x' } })), pendiente)
    expect(r).toEqual({ tipo: 'guardado', quizAttemptId: 5 })
  })
})
