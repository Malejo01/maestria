// @vitest-environment jsdom
/**
 * EQB15.1 · «Revisá y aprobá»: las editadas cuentan como revisadas, las aprobadas sobreviven a una recarga (borrador local) y se
 * borran al guardar o mandar, y las dos pantallas usan «Aprobar», «Rehacer» y «Quitar».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { TeacherQuizReview } from './teacher-quiz-review'
import { RevisarCuestionario, type RevisarCuestionarioProps } from './docente/revisar-cuestionario'
import { claveLocal } from '@/lib/borrador-local'
import type { Question, TeacherQuiz } from '@/lib/types'

vi.mock('next-auth/react', async () => {
  const { createContext } = await import('react')
  return { SessionContext: createContext({ data: { user: { id: 'docente-1' } } }) }
})

const pregunta = (n: number, extra: Partial<Question> = {}): Question =>
  ({ id: `p${n}`, type: 'true_false', question: `Enunciado ${n}`, correctAnswer: true, explanation: 'x', topic: 't', topicName: 'Tema', ...extra }) as Question

const tarea = (questions: Question[], extra: Partial<TeacherQuiz> = {}): TeacherQuiz => ({
  id: 42,
  userId: 'docente-1',
  teacherProgramId: 14,
  title: 'Unidad 5',
  subjectName: 'Lengua',
  mode: 'mixto',
  status: 'saved',
  selectedTopics: [],
  questionCount: questions.length,
  questions,
  createdAt: '2026-12-22T00:00:00.000Z',
  updatedAt: '2026-12-22T00:00:00.000Z',
  ...extra,
})

const desdeMisTareas = (quiz: TeacherQuiz, onAprobarYMandar?: () => void) => (
  <TeacherQuizReview quiz={quiz} onClose={() => {}} onSaved={() => {}} onAprobarYMandar={onAprobarYMandar} />
)

const alArmar = (questions: Question[], extra: Partial<RevisarCuestionarioProps> = {}) => (
  <RevisarCuestionario
    titulo="Unidad 5"
    total={questions.length}
    estado="listo"
    preguntas={questions.map((p, i) => ({ id: p.id as string, indice: i + 1, pregunta: p }))}
    onEditar={() => {}}
    onRehacer={() => {}}
    onBorrar={() => {}}
    onAgregar={() => {}}
    onCompletarFaltantes={() => {}}
    onGuardar={() => {}}
    guardando={false}
    {...extra}
  />
)

const contador = () => document.querySelector('[data-contador-revisadas]')?.textContent
const boton = (name: string) => screen.getByRole('button', { name })
const guardadas = () => Object.keys(window.localStorage).filter((k) => k.startsWith(claveLocal('docente-1', 'aprobada-')))

beforeEach(() => {
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ valoraciones: [] }) }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe.each([
  ['desde Mis tareas', (q: Question[]) => desdeMisTareas(tarea(q))],
  ['al salir de Armar', (q: Question[]) => alArmar(q)],
])('EQB15.1 · %s', (_nombre, pantalla) => {
  it('al cargar, una editada cuenta como revisada', () => {
    render(pantalla([pregunta(1, { origin: 'editada' }), pregunta(2)]))
    expect(contador()).toBe('1 de 2 revisadas')
    expect(boton('Aprobada: pregunta 1').getAttribute('aria-pressed')).toBe('true')
  })

  it('la aprobada sigue aprobada después de recargar, y al sacarle la aprobación no vuelve', async () => {
    const preguntas = [pregunta(1), pregunta(2)]
    const primera = render(pantalla(preguntas))
    fireEvent.click(boton('Aprobar la pregunta 2'))
    expect(contador()).toBe('1 de 2 revisadas')
    primera.unmount()

    const segunda = render(pantalla(preguntas))
    await waitFor(() => expect(contador()).toBe('1 de 2 revisadas'))
    fireEvent.click(boton('Aprobada: pregunta 2'))
    segunda.unmount()
    expect(guardadas()).toHaveLength(0)
  })

  it('si la pregunta dice otra cosa, la aprobación guardada no vale', async () => {
    const primera = render(pantalla([pregunta(1)]))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    primera.unmount()
    render(pantalla([pregunta(1, { question: 'Otra consigna' })]))
    await new Promise((r) => setTimeout(r, 20))
    expect(contador()).toBe('0 de 1 revisada')
  })

  it('cada pregunta trae «Aprobar», «Editar», «Rehacer» y «Quitar»', () => {
    render(pantalla([pregunta(1)]))
    for (const texto of ['Aprobar', 'Editar', 'Rehacer', 'Quitar']) expect(screen.getByText(texto).closest('button')).toBeTruthy()
    expect(screen.queryByText(/^(Regenerar|Borrar)$/)).toBeNull()
  })
})

describe('EQB15.1 · lo aprobado se borra del dispositivo', () => {
  it('al mandar', async () => {
    const onMandar = vi.fn()
    render(desdeMisTareas(tarea([pregunta(1)]), onMandar))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    expect(guardadas()).toHaveLength(1)
    fireEvent.click(boton('Aprobar y mandar'))
    await waitFor(() => expect(onMandar).toHaveBeenCalled())
    expect(guardadas()).toHaveLength(0)
  })

  it('al guardar desde Mis tareas', async () => {
    const preguntas = [pregunta(1)]
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ quiz: { id: 42, question_count: 1, questions: preguntas } }) } as Response)
    render(desdeMisTareas(tarea(preguntas, { borrador: true })))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    fireEvent.click(boton('Listo: guardar'))
    await waitFor(() => expect(guardadas()).toHaveLength(0))
  })

  it('al guardar la tarea recién armada', () => {
    const preguntas = [pregunta(1)]
    const { rerender } = render(alArmar(preguntas))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    expect(guardadas()).toHaveLength(1)
    rerender(alArmar(preguntas, { despuesDeGuardar: { onMandar: () => {}, onProbar: () => {} } }))
    expect(guardadas()).toHaveLength(0)
  })
})
