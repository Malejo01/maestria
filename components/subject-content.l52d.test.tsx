// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Subject } from '@/lib/types'
import { dejarPasar } from '@/tests/lib/turnos'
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
vi.mock('@/components/docente/pantalla-de-limite', () => ({ DialogoDeLimite: ({ bloqueo }: { bloqueo: { plan: { motivo: string } } | null }) => (bloqueo ? <p>límite {bloqueo.plan.motivo}</p> : null) }))

/** L52 (C624) · Con el plan vencido, «Generar» muestra el límite sin pedir cantidad ni enfoque. Datos ficticios. */
import { SubjectContent } from './subject-content'

afterEach(async () => {
  cleanup()
  await new Promise<void>((resolver) => setTimeout(resolver, 0))
  vi.unstubAllGlobals()
})

const materia = { id: 'fisica', name: 'Física', source: 'teacher', programId: 5, units: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Tema 1' }] }] } as unknown as Subject

const conPlan = async (estado: string, sinPlan?: { materias: number[]; grupos: number[] }) => {
  olvidarLecturas()
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    new Response(JSON.stringify(url === '/api/teacher/plan' ? { plan: { estado, nivel: 1, cupo: 5, alumnos: 6, cupoGratis: 2 }, renovar: null, sinPlan } : {}))))
  render(<SubjectContent subject={materia} />)
  await dejarPasar(30)
  fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
}

describe('SubjectContent · «Generar» con el plan vencido', () => {
  it('abre el límite y no el diálogo de cantidad y enfoque', async () => {
    await conPlan('vencido')
    expect(screen.getByText('límite vencido')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'modo teórico' })).toBeNull()
  })
  it.each([
    ['con el plan al día', 'activo', undefined],
    ['en la materia de un curso del instituto', 'vencido', { materias: [5], grupos: [] }],
  ])('%s, el diálogo de siempre', async (_caso, estado, sinPlan) => {
    await conPlan(estado, sinPlan)
    expect(screen.getByRole('button', { name: 'modo teórico' })).toBeTruthy()
    expect(screen.queryByText(/^límite/)).toBeNull()
  })
})
