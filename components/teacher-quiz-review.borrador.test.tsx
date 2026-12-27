// @vitest-environment jsdom
/** EQD5.1 (4) · Lo editado en «Revisá y aprobá» sobrevive a una sesión vencida, sin pisar lo que cambió mientras tanto. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SessionProvider } from 'next-auth/react'
import { TeacherQuizReview } from './teacher-quiz-review'
import { guardar, leer } from '@/lib/borrador-local'
import { contenidoDePregunta } from '@/hooks/use-borrador-local'
import { BORRADOR_DE_REVISION as T, BORRADOR_LOCAL } from '@/lib/textos'
import type { Question, TeacherQuiz } from '@/lib/types'

const pregunta = (question: string) =>
  ({ id: 'q1', topic: 't1', topicName: 'Funciones', type: 'multiple_choice', question, options: ['4', '3'], correctAnswer: 0, explanation: 'x' }) as Question
const quiz = {
  id: 42, userId: 'u1', teacherProgramId: 14, title: 'Unidad 5', subjectName: 'Matemática', mode: 'mixto', status: 'saved',
  selectedTopics: [{ id: 't1', name: 'Funciones' }], questionCount: 1, questions: [pregunta('El grado es:')], createdAt: '2026-08-24T00:00:00.000Z', updatedAt: '2026-08-24T00:00:00.000Z',
} as unknown as TeacherQuiz
const sesion = { user: { id: 'docente-1', role: 'DOCENTE' }, expires: '2099-01-01' }

const pinta = (props: Partial<Parameters<typeof TeacherQuizReview>[0]> = {}) =>
  render(
    <SessionProvider session={sesion as never}>
      <TeacherQuizReview quiz={quiz} onClose={vi.fn()} onSaved={vi.fn()} {...props} />
    </SessionProvider>,
  )
const guardado = () => leer<{ pregunta: Question }[]>(window.localStorage, 'docente-1', 'revision-42')
const dejarBorrador = (antes: Question, ahora: string) =>
  guardar(window.localStorage, 'docente-1', 'revision-42', [{ antes: contenidoDePregunta(antes), pregunta: { ...pregunta(ahora), origin: 'editada' } }])
const editar = async (texto: string) => {
  fireEvent.click(screen.getByRole('button', { name: /Editar la pregunta 1/i }))
  const campo = await screen.findByDisplayValue('El grado es:')
  fireEvent.change(campo, { target: { value: texto } })
}

beforeEach(() => {
  window.localStorage.clear()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQD5.1 · borrador de la revisión', () => {
  it('al irse (vence la sesión) queda lo escrito', async () => {
    const vista = pinta()
    await new Promise<void>((r) => queueMicrotask(r))
    await waitFor(() => expect(screen.getByRole('status', { name: BORRADOR_LOCAL.etiqueta })).toBeTruthy())
    await editar('El grado de p(x) es:')
    await waitFor(() => expect(guardado()?.valor[0].pregunta.question).toBe('El grado de p(x) es:'), { timeout: 5000 })
    vista.unmount()
    expect(guardado()).not.toBeNull()
  })

  it('al volver se ofrece y se recupera', async () => {
    dejarBorrador(pregunta('El grado es:'), 'Mi versión')
    pinta()
    fireEvent.click(await screen.findByRole('button', { name: BORRADOR_LOCAL.recuperar }))
    expect(await screen.findByText(/Mi versión/)).toBeTruthy()
    expect(screen.queryByText(T.cambio)).toBeNull()
  })

  it('si la pregunta cambió mientras tanto, no la pisa: la muestra y ella decide', async () => {
    dejarBorrador(pregunta('Cómo era antes'), 'Mi versión')
    pinta()
    fireEvent.click(await screen.findByRole('button', { name: BORRADOR_LOCAL.recuperar }))
    expect(await screen.findByText(T.cambio)).toBeTruthy()
    expect(screen.getByText('El grado es:')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: T.usarLoMio }))
    await waitFor(() => expect(screen.queryByText('El grado es:')).toBeNull())
    expect(screen.getByText(/Mi versión/)).toBeTruthy()
  })

  it('al guardar se borra, y lo que se escriba después se vuelve a guardar', async () => {
    dejarBorrador(pregunta('El grado es:'), 'Mi versión')
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? new Response(JSON.stringify({ quiz: { id: 42, status: 'saved', question_count: 1, questions: JSON.parse(String(init.body)).questions } }))
        : new Response('{}')))
    const onSaved = vi.fn()
    const vista = pinta({ onSaved })
    fireEvent.click(await screen.findByRole('button', { name: BORRADOR_LOCAL.recuperar }))
    fireEvent.click(await screen.findByRole('button', { name: /^Guardar/ }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    vista.unmount()
    expect(guardado()).toBeNull()
  })

  it('«Salir sin guardar» lo descarta', async () => {
    const onClose = vi.fn()
    const vista = pinta({ onClose })
    await editar('Algo que no quiero')
    await waitFor(() => expect(guardado()).not.toBeNull(), { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }))
    fireEvent.click(await screen.findByRole('button', { name: /Salir sin guardar/ }))
    expect(onClose).toHaveBeenCalled()
    vista.unmount()
    expect(guardado()).toBeNull()
  })
})
