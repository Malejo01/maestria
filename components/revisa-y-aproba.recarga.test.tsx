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
import { CONFIRMAR } from '@/lib/textos'
import type { Question, TeacherQuiz } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'

vi.mock('next-auth/react', async () => {
  const { createContext } = await import('react')
  const sesion = { data: { user: { id: 'docente-1' } }, status: 'authenticated' }
  return { SessionContext: createContext(sesion), useSession: () => sesion }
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
/** ux71: tras generar (Armar), el pie dice además que es opcional; en Mis tareas, sobre una tarea guardada, no. */
const pie = (cuenta: string, donde: string) => (donde === 'al salir de Armar' ? `${cuenta} (es opcional)` : cuenta)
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
    expect(contador()).toBe(pie('1 de 2 revisadas', _nombre))
    expect(boton('Aprobada: pregunta 1').getAttribute('aria-pressed')).toBe('true')
  })

  it('la aprobada sigue aprobada después de recargar, y al sacarle la aprobación no vuelve', async () => {
    const preguntas = [pregunta(1), pregunta(2)]
    const primera = render(pantalla(preguntas))
    fireEvent.click(boton('Aprobar la pregunta 2'))
    expect(contador()).toBe(pie('1 de 2 revisadas', _nombre))
    primera.unmount()

    const segunda = render(pantalla(preguntas))
    await waitFor(() => expect(contador()).toBe(pie('1 de 2 revisadas', _nombre)))
    fireEvent.click(boton('Aprobada: pregunta 2'))
    segunda.unmount()
    expect(guardadas()).toHaveLength(0)
  })

  it('si la pregunta dice otra cosa, la aprobación guardada no vale', async () => {
    const primera = render(pantalla([pregunta(1)]))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    primera.unmount()
    render(pantalla([pregunta(1, { question: 'Otra consigna' })]))
    await dejarPasar(20)
    expect(contador()).toBe(pie('0 de 1 revisada', _nombre))
  })

  it('cada pregunta trae «Aprobar», «Editar», «Rehacer» y «Quitar»', () => {
    render(pantalla([pregunta(1)]))
    for (const texto of ['Aprobar', 'Editar', 'Rehacer', 'Quitar']) expect(screen.getByText(texto).closest('button')).toBeTruthy()
    expect(screen.queryByText(/^(Regenerar|Borrar)$/)).toBeNull()
  })
})

describe('EQB17.2 · en Mis tareas lo editado cuenta al tocar «Listo», sin guardar', () => {
  const editar = (n: number) => {
    fireEvent.click(boton(`Editar la pregunta ${n}`))
    fireEvent.change(screen.getByDisplayValue(`Enunciado ${n}`), { target: { value: 'Consigna nueva' } })
    fireEvent.click(boton(`Listo: terminar de editar la pregunta ${n}`))
  }

  it('cuenta la editada, y si se sale sin guardar la recarga no la trae aprobada', async () => {
    const preguntas = [pregunta(1), pregunta(2)]
    const primera = render(desdeMisTareas(tarea(preguntas)))
    editar(2)
    expect(contador()).toBe('1 de 2 revisadas')
    expect(boton('Aprobada: pregunta 2').getAttribute('aria-pressed')).toBe('true')
    expect(fetch).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ method: 'PATCH' }))
    primera.unmount()

    render(desdeMisTareas(tarea(preguntas)))
    await dejarPasar(20)
    expect(contador()).toBe('0 de 2 revisadas')
  })

  it('«Listo» sin cambiar nada no la da por revisada', () => {
    render(desdeMisTareas(tarea([pregunta(1)])))
    fireEvent.click(boton('Editar la pregunta 1'))
    fireEvent.click(boton('Listo: terminar de editar la pregunta 1'))
    expect(contador()).toBe('0 de 1 revisada')
  })
})

describe('EQB15.1 · lo aprobado se borra del dispositivo al mandar, no al guardar', () => {
  it('al mandar desde Mis tareas', async () => {
    const onMandar = vi.fn()
    render(desdeMisTareas(tarea([pregunta(1)]), onMandar))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    expect(guardadas()).toHaveLength(1)
    fireEvent.click(boton('Aprobar y mandar'))
    await waitFor(() => expect(onMandar).toHaveBeenCalled())
    expect(guardadas()).toHaveLength(0)
  })

  it('guardar desde Mis tareas la conserva', async () => {
    const preguntas = [pregunta(1)]
    vi.mocked(fetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ quiz: { id: 42, question_count: 1, questions: preguntas } }) } as Response)
    render(desdeMisTareas(tarea(preguntas, { borrador: true })))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    fireEvent.click(boton('Listo: guardar'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Listo: guardar' })).toBeNull())
    expect(guardadas()).toHaveLength(1)
  })

  it('al salir de Armar, guardar la conserva y «Mandar la tarea» la borra', () => {
    const preguntas = [pregunta(1)]
    const onMandar = vi.fn()
    const { rerender } = render(alArmar(preguntas))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    rerender(alArmar(preguntas, { despuesDeGuardar: { onMandar, onProbar: () => {} } }))
    expect(guardadas()).toHaveLength(1)
    fireEvent.click(boton('Mandar la tarea'))
    expect(onMandar).toHaveBeenCalled()
    expect(guardadas()).toHaveLength(0)
  })
})

describe('EQB15.1 · ids repetidos y entradas de otras tareas', () => {
  const repetidas = [pregunta(1), pregunta(2, { id: 'p1' })]

  it.each([
    ['desde Mis tareas', () => desdeMisTareas(tarea(repetidas))],
    ['al salir de Armar', () => alArmar(repetidas)],
  ])('%s: aprobar una no aprueba a la que repite su id, ni al recargar', async (_nombre, pantalla) => {
    const primera = render(pantalla())
    fireEvent.click(boton('Aprobar la pregunta 1'))
    expect(contador()).toBe(pie('1 de 2 revisadas', _nombre))
    primera.unmount()
    render(pantalla())
    await waitFor(() => expect(contador()).toBe(pie('1 de 2 revisadas', _nombre)))
    expect(boton('Aprobar la pregunta 2')).toBeTruthy()
  })

  it('«q1» de otra tarea no pisa ni borra la de esta', async () => {
    const una = [pregunta(1)]
    const otra = [pregunta(1, { question: 'De otra tarea' })]
    const primera = render(desdeMisTareas(tarea(una)))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    primera.unmount()
    const segunda = render(desdeMisTareas(tarea(otra, { id: 43 })))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    expect(guardadas()).toHaveLength(2)
    fireEvent.click(boton('Aprobada: pregunta 1'))
    expect(guardadas()).toHaveLength(1)
    segunda.unmount()
    render(desdeMisTareas(tarea(una)))
    await waitFor(() => expect(contador()).toBe('1 de 1 revisada'))
  })

  it('«Quitar» borra la entrada: desde Mis tareas, al confirmar', () => {
    render(desdeMisTareas(tarea([pregunta(1), pregunta(2)])))
    fireEvent.click(boton('Aprobar la pregunta 2'))
    fireEvent.click(boton('Quitar la pregunta 2'))
    fireEvent.click(screen.getByRole('button', { name: CONFIRMAR.quitarPregunta.si }))
    expect(guardadas()).toHaveLength(0)
    expect(contador()).toBe('0 de 1 revisada')
  })

  it('«Quitar» borra la entrada: al salir de Armar, cuando la pregunta se va', () => {
    const { rerender } = render(alArmar([pregunta(1), pregunta(2)]))
    fireEvent.click(boton('Aprobar la pregunta 2'))
    rerender(alArmar([pregunta(1)]))
    expect(guardadas()).toHaveLength(0)
  })

  it('«Rehacer» conserva la aprobación hasta que llega la nueva', () => {
    const { rerender } = render(alArmar([pregunta(1)]))
    fireEvent.click(boton('Aprobar la pregunta 1'))
    fireEvent.click(boton('Rehacer la pregunta 1'))
    expect(contador()).toBe(pie('1 de 1 revisada', 'al salir de Armar'))
    expect(guardadas()).toHaveLength(1)
    rerender(alArmar([pregunta(1, { question: 'La nueva', origin: 'ai_regenerada' })]))
    expect(contador()).toBe(pie('0 de 1 revisada', 'al salir de Armar'))
    expect(guardadas()).toHaveLength(0)
  })

  it('al abrir se barren las entradas vencidas', async () => {
    const vencida = claveLocal('docente-1', 'aprobada-vieja')
    window.localStorage.setItem(vencida, JSON.stringify({ version: 1, duenio: 'docente-1', guardadoEl: '2020-01-01T00:00:00.000Z', valor: true }))
    render(alArmar([pregunta(1)]))
    await waitFor(() => expect(window.localStorage.getItem(vencida)).toBeNull())
  })
})
