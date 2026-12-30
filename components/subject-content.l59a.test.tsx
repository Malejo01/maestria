// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { Subject } from '@/lib/types'
import { resolveQuizRequest } from '@/lib/quiz-generation'
import { buildEducationSystemPrompt } from '@/lib/education-context'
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
  QuizModeDialog: ({ open, onSelectMode, dificultad, onDificultadChange }: { open: boolean; onSelectMode: (m: 'teorico') => void; dificultad?: string; onDificultadChange?: (d: 'avanzado') => void }) =>
    open ? (
      <>
        <button onClick={() => onDificultadChange?.('avanzado')}>dificultad {dificultad}</button>
        <button onClick={() => onSelectMode('teorico')}>modo teórico</button>
      </>
    ) : null,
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
describe('SubjectContent · L59 (K17): la dificultad de la docente', () => {
  const generar = async (antes: () => void) => {
    olvidarLecturas()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })))
    render(<SubjectContent subject={materia} />)
    fireEvent.click(screen.getByRole('button', { name: /Generar la tarea/ }))
    antes()
    fireEvent.click(screen.getByRole('button', { name: 'modo teórico' }))
    await screen.findByText('revisión abierta')
    return (revision.mock.calls.at(-1)![0] as { fuente: { cuerpo: Record<string, unknown> } }).fuente.cuerpo
  }

  it('sin tocar nada va «intermedio»', async () => {
    const cuerpo = await generar(() => expect(screen.getByRole('button', { name: 'dificultad intermedio' })).toBeTruthy())
    expect(cuerpo.difficulty).toBe('intermedio')
  })

  it('la elegida se manda al servidor y llega al prompt', async () => {
    const cuerpo = await generar(() => fireEvent.click(screen.getByRole('button', { name: 'dificultad intermedio' })))
    expect(cuerpo.difficulty).toBe('avanzado')
    const pedido = resolveQuizRequest(cuerpo)
    expect(pedido.ok && pedido.params.difficulty).toBe('avanzado')
    expect(buildEducationSystemPrompt({ materia: 'Física', difficulty: 'avanzado' })).toContain('AVANZAD')
  })
})
