// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Subject, TeacherQuiz } from '@/lib/types'
import { olvidarLecturas } from '@/lib/pedir-json'

const { revision } = vi.hoisted(() => ({ revision: vi.fn() }))

vi.mock('@/lib/store', () => {
  const estado = {
    selectedTopics: [{ id: 't1', name: 'Tema 1' }],
    toggleTopic: vi.fn(),
    setActiveView: vi.fn(),
    startQuiz: vi.fn(),
    getUsedQuestionIds: () => [],
    addTeacherQuiz: vi.fn(),
    updateTeacherQuiz: vi.fn(),
    teacherQuizzes: [],
    setTeacherQuizzes: vi.fn(),
    setTareaParaAlumno: vi.fn(),
    userProfile: { role: 'DOCENTE' },
    currentQuiz: null,
    tareaParaAlumno: null,
  }
  return { useAppStore: Object.assign((elegir?: (e: typeof estado) => unknown) => (elegir ? elegir(estado) : estado), { getState: () => estado }) }
})
vi.mock('@/hooks/use-generar-en-vivo', () => ({ useGenerarEnVivo: () => ({ generar: vi.fn() }) }))
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('./quiz-mode-dialog-perezoso', () => ({
  QuizModeDialog: ({ open, onSelectMode }: { open: boolean; onSelectMode: (m: 'teorico') => void }) =>
    open ? <button onClick={() => onSelectMode('teorico')}>modo teórico</button> : null,
}))
vi.mock('@/components/docente/revision-en-vivo', () => ({
  RevisionEnVivo: (p: unknown) => {
    revision(p)
    return <p>revisión abierta</p>
  },
}))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))
vi.mock('@/components/docente/pantalla-de-limite', () => ({ DialogoDeLimite: () => null }))

import { SubjectContent } from './subject-content'

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const materia = { id: 'fisica', name: 'Física', source: 'teacher', programId: 5, units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }] } as unknown as Subject
const tarea = { id: 9, teacherProgramId: 5, title: 'T', subjectName: 'Física', status: 'saved', selectedTopics: [], questions: [], questionCount: 0 } as unknown as TeacherQuiz

describe('SubjectContent · EQB16.2b: volver a «Mandar la tarea» desde Armar', () => {
  it('la segunda vez conserva «Hasta» e intentos de la primera', async () => {
    olvidarLecturas()
    const enviados: { dueAt: string | null; opensAt: string | null; maxAttempts: number | null }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [{ id: 4, name: '3.º A', join_code: 'ABC', status: 'open', teacher_program_id: 5, member_count: 2 }] })
        if (url.includes('/destinatarios')) return json({ disponible: true, permitido: true, alumnos: [] })
        if (url.endsWith('/assignments')) {
          if (init?.method === 'POST') enviados.push(JSON.parse(String(init.body)))
          return json({ assignments: enviados.slice(-1).map((e) => ({ teacher_quiz_id: 9, opens_at: e.opensAt, due_at: e.dueAt, max_attempts: e.maxAttempts })) })
        }
        return json({ alumnos: [] })
      }),
    )
    render(<SubjectContent subject={materia} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await screen.findByText('revisión abierta')
    const mandar = () => act(async () => (revision.mock.calls.at(-1)![0] as { alMandar: (q: TeacherQuiz) => void }).alMandar(tarea))
    const habilitado = async (nombre: string) => {
      const boton = (await screen.findByRole('button', { name: nombre })) as HTMLButtonElement
      await waitFor(() => expect(boton.disabled).toBe(false))
      return boton
    }

    await mandar()
    await habilitado('Mandar la tarea')
    fireEvent.click(screen.getByRole('button', { name: 'Poner fechas o límite de intentos' }))
    fireEvent.click(screen.getByRole('button', { name: /^En una semana / }))
    fireEvent.change(screen.getByLabelText('Cuántas veces la pueden hacer'), { target: { value: '2' } })
    fireEvent.click(await habilitado('Mandar la tarea'))
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }))

    await mandar()
    fireEvent.click(await habilitado('Volver a mandar la tarea'))
    await waitFor(() => expect(enviados).toHaveLength(2))
    await screen.findByLabelText('Mensaje para WhatsApp')
    expect(enviados[0].dueAt).not.toBeNull()
    expect(enviados[1]).toEqual(enviados[0])
  })
})

describe('SubjectContent · EQB28.1b: el `&grupo=` no queda para la tarea siguiente', () => {
  const armar = async () => {
    olvidarLecturas()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 })
        if (url === '/api/teacher/classrooms') return json({ classrooms: [] })
        return json({ alumnos: [] })
      }),
    )
    window.history.replaceState(null, '', '/teacher?seccion=tareas&armar=1&materia=5&grupo=4')
    render(<SubjectContent subject={materia} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await screen.findByText('revisión abierta')
    return revision.mock.calls.at(-1)![0] as { alMandar: (q: TeacherQuiz) => void; alCerrar: () => void }
  }

  it('al cerrar el diálogo sin mandar, sale de la URL', async () => {
    const vista = await armar()
    await act(async () => vista.alMandar(tarea))
    expect(window.location.search).toContain('grupo=4')
    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar' }))
    expect(window.location.search).toBe('?seccion=tareas&armar=1&materia=5')
  })

  it('al dejar la revisión sin mandar, también', async () => {
    const vista = await armar()
    await act(async () => vista.alCerrar())
    expect(window.location.search).toBe('?seccion=tareas&armar=1&materia=5')
  })
})
